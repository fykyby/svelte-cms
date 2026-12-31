import { createHash } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import { googleConnection } from '../db/schema.js';
import { searchConsole } from '../google/search-console.js';
import { createSearchConnectionService } from './search-connection.js';

const SCOPE = 'openid email https://www.googleapis.com/auth/webmasters';
const options = { origin: 'https://www.site.test', secret: 'the secret of the app' };
const claims = Buffer.from(JSON.stringify({ email: 'ada@google.test' })).toString('base64url');

let connection: Awaited<ReturnType<typeof connectUnitDatabase>>;
/** What the app sent to Google for tokens. */
let asked: Record<string, string>[] = [];
let token: () => Response;
let sites: string[];

const giveToken = (scope = SCOPE) =>
	Response.json({
		access_token: 'short',
		expires_in: 3600,
		refresh_token: 'lasting',
		scope,
		id_token: `head.${claims}.signature`
	});

beforeAll(async () => {
	connection = await connectUnitDatabase('search_connection');
}, 30_000);
afterAll(() => connection?.close());

beforeEach(async () => {
	await connection.db.delete(googleConnection);
	vi.spyOn(console, 'error').mockImplementation(() => {});
	asked = [];
	token = giveToken;
	sites = ['sc-domain:other.test', 'sc-domain:site.test', 'sc-creator-profile:x'];
	vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
		if (url.endsWith('/token') || url.endsWith('/revoke')) {
			asked.push(Object.fromEntries(init.body as URLSearchParams));
			return Promise.resolve(token());
		}
		return Promise.resolve(
			Response.json({
				siteEntry: sites.map((siteUrl) => ({ siteUrl, permissionLevel: 'siteOwner' }))
			})
		);
	});
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

const create = (secret = options.secret) =>
	createSearchConnectionService(
		connection.db,
		searchConsole({ clientId: 'client', clientSecret: 'client-secret' }),
		{ ...options, secret }
	);

/** Goes to Google and back. */
async function logIn(service = create(), answer: Record<string, string> = { code: 'once' }) {
	const { url, ticket } = service.start();
	const state = new URL(url).searchParams.get('state') ?? '';
	return service.finish(ticket, new URLSearchParams({ state, ...answer }));
}

it('connects an account, and finds the site among those that it has', async () => {
	const service = create();
	expect(await service.get()).toMatchObject({ kind: 'login', account: undefined });
	expect(await service.open()).toBeUndefined();

	const { url, ticket } = service.start();
	const { searchParams: sent } = new URL(url);
	expect(sent.get('redirect_uri')).toBe('https://www.site.test/_/google/callback');
	expect(sent.get('access_type')).toBe('offline');
	const params = new URLSearchParams({ code: 'once', state: sent.get('state') ?? '' });
	expect(await service.finish(ticket, params)).toBe('connected');
	const verifier = asked[0]?.code_verifier ?? '';
	expect(createHash('sha256').update(verifier).digest('base64url')).toBe(
		sent.get('code_challenge')
	);

	expect(await service.get()).toEqual({
		kind: 'login',
		account: 'ada@google.test',
		property: 'sc-domain:site.test',
		redirectUri: 'https://www.site.test/_/google/callback'
	});
	expect((await service.listProperties()).data).toEqual([
		'sc-domain:other.test',
		'sc-domain:site.test'
	]);
	expect((await service.open())?.property).toBe('sc-domain:site.test');
});

it('keeps the login encrypted, and useless with another secret', async () => {
	await logIn();
	const [row] = await connection.db.select().from(googleConnection);
	expect(JSON.stringify(row)).not.toContain('lasting');
	expect((await create().get()).account).toBe('ada@google.test');
	expect((await create('another').get()).account).toBeUndefined();
});

it('only accepts what this browser asked for', async () => {
	const service = create();
	const { ticket } = service.start();
	const other = new URLSearchParams({ code: 'once', state: 'made up' });
	expect(await service.finish(ticket, other)).toBe('expired');
	expect(await service.finish(undefined, new URLSearchParams({ code: 'once' }))).toBe('expired');
	expect(asked).toEqual([]);
});

it('says why it was not connected', async () => {
	expect(await logIn(create(), { error: 'access_denied' })).toBe('denied');
	token = () => giveToken('openid email');
	expect(await logIn()).toBe('incomplete');
	token = () => Response.json({ error: 'invalid_client' }, { status: 401 });
	expect(await logIn()).toBe('failed');
	expect(await connection.db.select().from(googleConnection)).toEqual([]);
});

it('waits for a choice if it is not clear which site it is', async () => {
	sites = ['sc-domain:other.test'];
	const service = create();
	await logIn(service);
	expect(await service.open()).toBeUndefined();
	await expect(service.chooseProperty('sc-domain:not-mine.test')).rejects.toThrow('no access');
	await service.chooseProperty('sc-domain:other.test');
	expect((await service.open())?.property).toBe('sc-domain:other.test');
});

it('says when the login has ended', async () => {
	await logIn();
	token = () => Response.json({ error: 'invalid_grant' }, { status: 400 });
	// Another one, as the first still has a token that works.
	expect((await create().listProperties()).problem).toContain(
		'ada@google.test at Google has ended'
	);
});

it('ends the login at Google when it is disconnected', async () => {
	const service = create();
	await logIn(service);
	await service.disconnect();
	expect(asked.at(-1)).toEqual({ token: 'lasting' });
	expect((await service.get()).account).toBeUndefined();
});
