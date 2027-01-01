import { generateKeyPairSync } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import type { StoredPage } from '../../core/content.js';
import { pages, searchVerification } from '../db/schema.js';
import { searchConsole } from '../google/search-console.js';
import { createSearchConnectionService } from './search-connection.js';

const { privateKey } = generateKeyPairSync('rsa', {
	modulusLength: 2048,
	privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
	publicKeyEncoding: { type: 'spki', format: 'pem' }
});
const ORIGIN = 'https://www.example.com';
const SITE = `${ORIGIN}/`;

let connection: Awaited<ReturnType<typeof connectUnitDatabase>>;
/** What the app asked Google for, without the tokens. */
let asked: { path: string; body: unknown }[] = [];
/** The code that the home page had when Google looked for it. */
let seen: string | undefined;
/** How Google answers once it looked. */
let found: () => Response;
let isInMaintenance: boolean;

const create = ({ property, account = 'cms@project.test', origin = ORIGIN } = {} as Options) =>
	createSearchConnectionService(
		connection.db,
		searchConsole({
			key: JSON.stringify({ client_email: account, private_key: privateKey }),
			property
		}),
		{
			getMaintenanceMessage: () =>
				Promise.resolve(isInMaintenance ? { title: 'Soon', text: '' } : undefined)
		},
		origin
	);
interface Options {
	property?: string;
	account?: string;
	origin?: string;
}

const publishHome = async (settings: Partial<StoredPage> = {}) => {
	const draft = { title: 'Home', description: '', layout: 'main', blocks: [] };
	await connection.db.insert(pages).values({
		path: '/',
		draft,
		published: { ...draft, ...settings }
	});
};

beforeAll(async () => {
	connection = await connectUnitDatabase('search_connection');
}, 30_000);
afterAll(() => connection?.close());

beforeEach(async () => {
	await connection.db.delete(searchVerification);
	await connection.db.delete(pages);
	vi.spyOn(console, 'error').mockImplementation(() => {});
	asked = [];
	seen = undefined;
	found = () => Response.json({});
	isInMaintenance = false;
	vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
		if (url === 'https://oauth2.googleapis.com/token') {
			return Response.json({ access_token: 'token' });
		}
		const body: unknown = init.body ? JSON.parse(init.body as string) : undefined;
		const path = url.replace('https://www.googleapis.com/', '');
		asked.push({ path, body });
		if (path === 'siteVerification/v1/token') {
			const isTag = JSON.stringify(body).includes('META');
			return Response.json({
				token: isTag
					? '<meta name="google-site-verification" content="code-1" />'
					: 'google-site-verification=code-1'
			});
		}
		if (path.startsWith('siteVerification/v1/webResource')) {
			seen = await create().getTagCode();
			return found();
		}
		return new Response(null, { status: 204 });
	});
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

it('verifies the site with a tag that is on the home page before Google looks', async () => {
	await publishHome();
	const service = create();
	expect(await service.get()).toEqual({
		account: 'cms@project.test',
		property: SITE,
		method: 'tag',
		isVerified: false
	});
	expect(await service.open()).toBeUndefined();
	expect(await service.getTagCode()).toBeUndefined();

	await service.verify();
	expect(seen).toBe('code-1');
	const site = { type: 'SITE', identifier: SITE };
	expect(asked).toEqual([
		{ path: 'siteVerification/v1/token', body: { site, verificationMethod: 'META' } },
		{ path: 'siteVerification/v1/webResource?verificationMethod=META', body: { site } },
		{ path: 'webmasters/v3/sites/https%3A%2F%2Fwww.example.com%2F', body: undefined }
	]);
	expect((await service.get()).isVerified).toBe(true);
	expect(await service.open()).toMatchObject({ account: 'cms@project.test', property: SITE });
	expect(await service.getTagCode()).toBe('code-1');
});

it('verifies a whole domain with a DNS record, and adds no tag', async () => {
	const service = create({ property: 'sc-domain:example.com' });
	expect(await service.get()).toMatchObject({ method: 'dns', isVerified: false });
	expect((await service.getDnsRecord()).data).toEqual({
		domain: 'example.com',
		value: 'google-site-verification=code-1'
	});

	found = () => new Response('no record', { status: 400 });
	await expect(service.verify()).rejects.toThrow("didn't find the DNS record yet");
	found = () => Response.json({});
	await service.verify();
	expect(asked.at(-2)).toEqual({
		path: 'siteVerification/v1/webResource?verificationMethod=DNS_TXT',
		body: { site: { type: 'INET_DOMAIN', identifier: 'example.com' } }
	});
	expect((await service.open())?.property).toBe('sc-domain:example.com');
	expect(await service.getTagCode()).toBeUndefined();
});

it('says why Google could not verify the site, and keeps the tag for the next time', async () => {
	await publishHome();
	found = () => new Response('no tag', { status: 400 });
	await expect(create().verify()).rejects.toThrow(`didn't find its tag on ${SITE}`);
	expect(await create().open()).toBeUndefined();
	expect(await create().getTagCode()).toBe('code-1');

	await expect(create({ origin: 'http://localhost:5173' }).verify()).rejects.toThrow(
		'only on this computer'
	);
	found = () => new Response('disabled', { status: 403 });
	await expect(create().verify()).rejects.toThrow('Turn on the Site Verification API');
});

it('asks Google for nothing while it could not see the home page', async () => {
	await expect(create().verify()).rejects.toThrow('Publish the home page first');
	await publishHome({ loginRequired: true });
	await expect(create().verify()).rejects.toThrow('logged in');
	isInMaintenance = true;
	await expect(create().verify()).rejects.toThrow('maintenance mode');
	expect(asked).toEqual([]);
});

it('stays verified if Google does not find the tag when it looks again', async () => {
	await publishHome();
	const service = create();
	await service.verify();
	found = () => new Response('no tag', { status: 400 });
	await expect(service.verify()).rejects.toThrow("didn't find");
	expect((await service.get()).isVerified).toBe(true);
});

it('has to be verified again for another account or site', async () => {
	await publishHome();
	await create().verify();
	for (const options of [{ account: 'new@project.test' }, { origin: 'https://example.org' }]) {
		const service = create(options);
		expect(await service.open()).toBeUndefined();
		expect(await service.getTagCode()).toBeUndefined();
	}
	expect(await create().open()).toBeDefined();
});

it('only accepts what Search Console calls a site', async () => {
	expect((await create({ property: '' }).get()).property).toBe(SITE);
	expect(() => create({ property: 'example.com' })).toThrow('`property` has to be');
	expect(() => create({ property: 'https://example.com' })).toThrow('`property` has to be');
});
