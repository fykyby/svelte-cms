import type { RequestEvent } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { readAppCode, wrongCode } from '../../../../e2e/totp.js';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import type { TwoFactorSetup } from '../../core/credentials.js';
import type { CmsUser } from '../../core/users.js';
import { session, twoFactor, user } from '../db/schema.js';
import { createAuthService } from './auth.js';
import { createAccount, createUserService } from './users.js';

const options = { origin: 'https://www.site.test', secret: 'the secret of the app, which is long' };
const grace = { name: 'Grace', email: 'grace@example.test', password: 'a long enough password' };
const ada: CmsUser = { id: 'ada', name: 'Ada', email: 'ada@example.test', role: 'admin' };

let connection: Awaited<ReturnType<typeof connectUnitDatabase>>;
let auth: ReturnType<typeof createAuthService>;
let users: ReturnType<typeof createUserService>;
let visits = 0;

beforeAll(async () => {
	connection = await connectUnitDatabase('two_factor');
	auth = createAuthService(connection.db, options);
	users = createUserService(connection.db, options);
}, 30_000);
afterAll(() => connection?.close());
beforeEach(async () => {
	const { db } = connection;
	await db.delete(user);
	await db.insert(user).values(ada);
	await createAccount(db, options, grace, 'editor');
});

/** A browser that keeps its cookies. Each has an address of its own, for the limit on attempts. */
function openBrowser() {
	const jar = new Map<string, string>();
	const address = `10.0.0.${++visits}`;
	return {
		jar,
		/** The next request. Like in SvelteKit, its headers don't get the cookies that it sets. */
		request(): RequestEvent {
			const cookie = [...jar].map(([name, value]) => `${name}=${encodeURIComponent(value)}`);
			return {
				request: new Request(options.origin, { headers: { cookie: cookie.join('; ') } }),
				getClientAddress: () => address,
				cookies: {
					getAll: () => [...jar].map(([name, value]) => ({ name, value })),
					set(name: string, value: string, { maxAge }: { maxAge?: number }) {
						if (maxAge === 0) jar.delete(name);
						else jar.set(name, value);
					}
				}
			} as unknown as RequestEvent;
		}
	};
}
type Browser = ReturnType<typeof openBrowser>;

const findSignedIn = async (browser: Browser) => (await auth.getUser(browser.request()))?.name;
const signIn = (browser: Browser) => auth.signInEditor(browser.request(), grace);

async function startSetup(browser: Browser): Promise<TwoFactorSetup> {
	const setup = await auth.setUpTwoFactor(browser.request(), grace.password);
	if (typeof setup === 'string') throw new Error(setup);
	return setup;
}

/** Turns it on for Grace. */
async function turnOn() {
	const browser = openBrowser();
	await signIn(browser);
	const setup = await startSetup(browser);
	expect(await auth.confirmTwoFactor(browser.request(), readAppCode(setup.secret))).toBe('ok');
	return { browser, ...setup };
}

const findGrace = async () => {
	const [found] = await connection.db.select().from(user).where(eq(user.email, grace.email));
	if (!found) throw new Error('Grace is gone');
	return found;
};

it('is only on once a code from the app was right', async () => {
	const browser = openBrowser();
	await signIn(browser);
	expect(await auth.confirmTwoFactor(browser.request(), '123456')).toBe('expired');
	expect(await auth.setUpTwoFactor(browser.request(), 'a wrong password')).toBe('wrong-password');

	const old = await startSetup(browser);
	const { uri, secret, backupCodes } = await startSetup(browser);
	expect(uri).toMatch(/^otpauth:\/\/totp\/www\.site\.test:grace%40example\.test\?/);
	expect(secret).not.toBe(old.secret);
	expect(new Set(backupCodes).size).toBe(10);
	expect(await auth.confirmTwoFactor(browser.request(), wrongCode(secret))).toBe('wrong-code');
	expect(await auth.hasTwoFactor((await findGrace()).id)).toBe(false);
	expect(await signIn(openBrowser())).toBe('ok');

	expect(await auth.confirmTwoFactor(browser.request(), readAppCode(secret))).toBe('ok');
	expect(await auth.hasTwoFactor((await findGrace()).id)).toBe(true);
	expect(await findSignedIn(browser)).toBe('Grace');
	expect(await auth.setUpTwoFactor(browser.request(), grace.password)).toBe('already-on');

	// Neither can be read in the database.
	const [saved] = await connection.db.select().from(twoFactor);
	expect(JSON.stringify(saved)).not.toContain(secret);
	expect(saved?.backupCodes).not.toContain(backupCodes[0]);
});

it('needs the password and then a code', async () => {
	const { secret } = await turnOn();
	const browser = openBrowser();
	expect(await auth.confirmSignInEditor(browser.request(), readAppCode(secret))).toBe('expired');
	expect(await auth.signInEditor(browser.request(), { ...grace, password: 'wrong one' })).toBe(
		'wrong-credentials'
	);

	expect(await signIn(browser)).toBe('code-required');
	expect(await findSignedIn(browser)).toBeUndefined();
	expect(await auth.confirmSignInEditor(browser.request(), wrongCode(secret))).toBe('wrong-code');
	expect(await findSignedIn(browser)).toBeUndefined();
	expect(await auth.confirmSignInEditor(browser.request(), readAppCode(secret))).toBe('ok');
	expect(await findSignedIn(browser)).toBe('Grace');
});

it('accepts each backup code once, and none of the old ones', async () => {
	const { browser, backupCodes } = await turnOn();
	const use = async (code = '') => {
		const other = openBrowser();
		await signIn(other);
		return auth.confirmSignInEditor(other.request(), code);
	};
	expect(await use(backupCodes[0])).toBe('ok');
	expect(await use(backupCodes[0])).toBe('wrong-code');

	expect(await auth.createBackupCodes(browser.request(), 'wrong one')).toBe('wrong-password');
	const created = await auth.createBackupCodes(browser.request(), grace.password);
	if (typeof created === 'string') throw new Error(created);
	expect(await use(backupCodes[1])).toBe('wrong-code');
	expect(await use(created.backupCodes[0])).toBe('ok');
});

it('limits wrong codes, also for someone who is signed in already', async () => {
	const { browser, secret } = await turnOn();
	const other = openBrowser();
	for (const challenged of [browser, other]) {
		const signedIn = new Map(challenged.jar);
		await signIn(challenged);
		// Like someone who signs in again in another tab.
		for (const [name, value] of signedIn) challenged.jar.set(name, value);
		for (let attempt = 0; attempt < 5; attempt++) {
			expect(await auth.confirmSignInEditor(challenged.request(), wrongCode(secret))).toBe(
				'wrong-code'
			);
		}
	}
	// Ten in a row lock it, with the right code too.
	const late = openBrowser();
	await signIn(late);
	expect(await auth.confirmSignInEditor(late.request(), readAppCode(secret))).toBe('locked');
});

it('asks for the password again after five wrong codes', async () => {
	const { secret } = await turnOn();
	const browser = openBrowser();
	await signIn(browser);
	for (let attempt = 0; attempt < 5; attempt++) {
		await auth.confirmSignInEditor(browser.request(), wrongCode(secret));
	}
	expect(await auth.confirmSignInEditor(browser.request(), readAppCode(secret))).toBe('expired');
});

it('can be turned off with the password', async () => {
	const { browser } = await turnOn();
	expect(await auth.turnOffTwoFactor(browser.request(), 'wrong one')).toBe('wrong-password');
	expect(await auth.turnOffTwoFactor(browser.request(), grace.password)).toBe('ok');
	expect(await findSignedIn(browser)).toBe('Grace');
	expect(await auth.createBackupCodes(browser.request(), grace.password)).toBe('not-on');
	expect(await signIn(openBrowser())).toBe('ok');
});

it('can be turned off by an admin, for others', async () => {
	const { secret } = await turnOn();
	const { id } = await findGrace();
	const find = async () =>
		(await users.list({ search: 'grace', page: 1 })).items.map((found) => found.twoFactor);
	expect(await find()).toEqual([true]);

	const waiting = openBrowser();
	await signIn(waiting);
	await users.removeTwoFactor(id, ada);
	expect(await find()).toEqual([false]);
	expect(await connection.db.select().from(twoFactor)).toEqual([]);
	expect(await auth.confirmSignInEditor(waiting.request(), readAppCode(secret))).toBe('expired');
	expect(await signIn(openBrowser())).toBe('ok');

	await expect(users.removeTwoFactor(ada.id, ada)).rejects.toThrow('on the account page');
	await connection.db.update(user).set({ role: null }).where(eq(user.id, id));
	await expect(users.removeTwoFactor(id, ada)).rejects.toThrow('no longer exists');
});

it('keeps out those who were suspended or lost their role before the code', async () => {
	const { secret } = await turnOn();
	const { id } = await findGrace();
	const { db } = connection;

	const suspended = openBrowser();
	await signIn(suspended);
	await users.setSuspended(id, true, ada);
	expect(await auth.confirmSignInEditor(suspended.request(), readAppCode(secret))).toBe(
		'suspended'
	);
	await users.setSuspended(id, false, ada);

	const demoted = openBrowser();
	await signIn(demoted);
	await db.update(user).set({ role: 'visitor' }).where(eq(user.id, id));
	expect(await auth.confirmSignInEditor(demoted.request(), readAppCode(secret))).toBe('expired');
	expect(await db.select().from(session)).toEqual([]);
});

it('works for visitors on the site, but not in the admin panel', async () => {
	const { secret } = await turnOn();
	await connection.db.update(user).set({ role: 'visitor' });

	const browser = openBrowser();
	expect(await signIn(browser)).toBe('wrong-credentials');
	expect(browser.jar.size).toBe(0);
	expect(await auth.signIn(browser.request(), grace)).toBe('code-required');
	expect(await auth.getSiteUser(browser.request())).toBeUndefined();
	expect(await auth.confirmSignIn(browser.request(), readAppCode(secret))).toBe('ok');
	expect(await auth.getSiteUser(browser.request())).toMatchObject({ name: 'Grace' });
});

it('looks for who sent a request once, unless it can change them', async () => {
	const browser = openBrowser();
	await signIn(browser);
	const rename = (name: string) => connection.db.update(user).set({ name });
	const reading = browser.request();
	await auth.renewSession(reading);
	await rename('New');
	expect(await auth.getUser(reading)).toMatchObject({ name: 'Grace' });
	expect(await auth.getSiteUser(reading)).toMatchObject({ name: 'Grace' });
	expect(await auth.getUser(browser.request())).toMatchObject({ name: 'New' });

	const { request, cookies } = browser.request();
	const writing = { cookies, request: new Request(request, { method: 'POST' }) };
	expect(await auth.getUser(writing)).toMatchObject({ name: 'New' });
	await rename('Newer');
	expect(await auth.getUser(writing)).toMatchObject({ name: 'Newer' });

	// Someone who logs out or in during the request isn't the one that it remembers.
	browser.jar.clear();
	expect(await auth.getSiteUser(reading)).toBeUndefined();
	await signIn(browser);
	expect(await auth.getSiteUser(reading)).toMatchObject({ name: 'Newer' });
});

it('gets a session and its user with one query, and what a role allows with another', async () => {
	const browser = openBrowser();
	await signIn(browser);
	const { db } = connection;
	const [joined, single] = [vi.spyOn(db.query.session, 'findFirst'), vi.spyOn(db, 'select')];
	try {
		expect(await auth.getUser(browser.request())).toMatchObject({ name: 'Grace', role: 'editor' });
		expect([joined.mock.calls.length, single.mock.calls.length]).toEqual([1, 1]);
		// Visitors and admins have no such role.
		for (const role of ['visitor', 'admin']) {
			await db.update(user).set({ role });
			joined.mockClear();
			single.mockClear();
			expect(await auth.getSiteUser(browser.request())).toMatchObject({ role });
			expect([joined.mock.calls.length, single.mock.calls.length]).toEqual([1, 0]);
		}
	} finally {
		joined.mockRestore();
		single.mockRestore();
	}
});
