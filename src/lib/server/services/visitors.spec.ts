import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import { createAuth, type AuthOptions } from '../auth.js';
import { invitations, signUps, user, verification } from '../db/schema.js';
import type { EmailMessage } from '../email/sender.js';
import { checkVisitorOptions } from '../visitors.js';
import { createAuthService } from './auth.js';
import { createUserService } from './users.js';
import { createVisitorService } from './visitors.js';

const visitorPaths = {
	signInPath: '/login',
	signUpPath: '/sign-up',
	resetPasswordPath: '/new-password',
	confirmEmailPath: '/confirm-email'
};
const send = vi.fn<(message: EmailMessage) => Promise<void>>(() => Promise.resolve());
const options: AuthOptions = {
	origin: 'https://www.site.test',
	secret: 'the secret of the app, which is long',
	email: { send },
	visitors: visitorPaths
};
const account = { name: 'Grace', password: 'a long enough password' };

let connection: Awaited<ReturnType<typeof connectUnitDatabase>>;
let visitors: ReturnType<typeof createVisitorService>;
let users: ReturnType<typeof createUserService>;

beforeAll(async () => {
	connection = await connectUnitDatabase('visitors');
	visitors = createVisitorService(connection.db, options);
	users = createUserService(connection.db, options);
}, 30_000);
afterAll(() => connection?.close());
beforeEach(async () => {
	send.mockClear();
	await connection.db.delete(user);
	await connection.db.delete(invitations);
	await connection.db.delete(signUps);
	await connection.db.delete(verification);
});

/** The token in the last email. */
function readToken(): string {
	const text = send.mock.lastCall?.[0].text ?? '';
	return /https:\/\/www\.site\.test\/sign-up\?token=([\w-]+)/.exec(text)?.[1] ?? '';
}
const findRole = async (email: string) =>
	(await connection.db.select().from(user)).find((saved) => saved.email === email)?.role;

describe('signing up', () => {
	it('needs the link from the email, which works once', async () => {
		await visitors.signUp('Grace@Example.test');
		expect(send.mock.lastCall?.[0].to).toBe('grace@example.test');
		expect((await visitors.list({ search: '', page: 1 })).total).toBe(0);

		const token = readToken();
		expect(await visitors.findSignUp(token)).toEqual({ email: 'grace@example.test' });
		const [saved] = await connection.db.select().from(signUps);
		expect(saved?.tokenHash).not.toContain(token);

		expect(await visitors.createAccount({ ...account, token })).toEqual({
			email: 'grace@example.test'
		});
		expect(await findRole('grace@example.test')).toBe('visitor');
		expect(await visitors.createAccount({ ...account, token })).toBeUndefined();
		expect(await visitors.findSignUp(token)).toBeUndefined();
		expect((await visitors.list({ search: 'grace', page: 1 })).items).toMatchObject([
			{ name: 'Grace', email: 'grace@example.test' }
		]);
	});

	it('only accepts the newest link, for one day', async () => {
		await visitors.signUp('grace@example.test');
		const old = readToken();
		await visitors.signUp('grace@example.test');
		const token = readToken();
		expect(await visitors.findSignUp(old)).toBeUndefined();
		expect(await visitors.findSignUp(token)).toBeDefined();

		await connection.db.update(signUps).set({ expiresAt: new Date(Date.now() - 1000) });
		expect(await visitors.createAccount({ ...account, token })).toBeUndefined();
	});

	it('only tells the owner of the address that there is an account', async () => {
		await visitors.signUp('grace@example.test');
		await visitors.createAccount({ ...account, token: readToken() });
		expect(await visitors.signUp('grace@example.test')).toBeUndefined();
		expect(send.mock.lastCall?.[0].text).toContain('there already is one');
		expect(send.mock.lastCall?.[0].text).toContain('https://www.site.test/login');
		expect(await connection.db.select().from(signUps)).toEqual([]);
	});

	it('can use texts of the app', async () => {
		const own = createVisitorService(connection.db, {
			...options,
			visitors: {
				...visitorPaths,
				emails: { signUp: (link) => ({ subject: 'Twoje konto', text: `Kliknij: ${link}` }) }
			}
		});
		await own.signUp('grace@example.test');
		expect(send.mock.lastCall?.[0]).toMatchObject({
			to: 'grace@example.test',
			subject: 'Twoje konto',
			html: expect.stringMatching(/^<p>Kliknij: https:/) as unknown
		});
	});
});

describe('visitors and the admin panel', () => {
	it('keeps visitors out of the list of users, and users out of that of visitors', async () => {
		await visitors.signUp('grace@example.test');
		await visitors.createAccount({ ...account, token: readToken() });
		const [grace] = (await visitors.list({ search: '', page: 1 })).items;
		await connection.db.insert(user).values([
			{ id: 'ada', name: 'Ada', email: 'ada@example.test', role: 'admin' },
			{ id: 'customer', name: 'Customer', email: 'c@example.test' }
		]);

		expect((await users.list({ search: '', page: 1 })).items.map(({ id }) => id)).toEqual(['ada']);
		await expect(visitors.remove('ada')).rejects.toThrow('no longer exists');
		await visitors.remove(grace?.id ?? '');
		expect((await visitors.list({ search: '', page: 1 })).total).toBe(0);
	});

	it('lets admins edit visitors, but not users this way', async () => {
		const ada = { id: 'ada', name: 'Ada', email: 'ada@example.test', role: 'admin' } as const;
		await connection.db.insert(user).values(ada);
		await visitors.signUp('grace@example.test');
		await visitors.createAccount({ ...account, token: readToken() });
		const list = async () => (await visitors.list({ search: '', page: 1 })).items;
		const id = (await list())[0]?.id ?? '';

		const changes = { name: 'Grace H.', email: 'hopper@example.test' };
		await connection.db.insert(verification).values({
			id: '1',
			identifier: 'reset-password:a',
			value: id,
			expiresAt: new Date(Date.now() + 60_000)
		});
		await visitors.update(id, changes);
		expect(await list()).toMatchObject([{ ...changes, twoFactor: false }]);
		expect(await findRole(changes.email)).toBe('visitor');
		// A link that went to the old email.
		expect(await connection.db.select().from(verification)).toEqual([]);

		await expect(visitors.update(id, { ...changes, email: ada.email })).rejects.toThrow(
			'Another account has this email'
		);
		await expect(visitors.update(ada.id, changes)).rejects.toThrow('no longer exists');

		await users.setPassword(id, 'a password from an admin', ada);
		const { api } = createAuth(connection.db, options);
		const signIn = (password: string) =>
			api.signInEmail({ body: { email: changes.email, password } });
		await expect(signIn(account.password)).rejects.toThrow();
		expect((await signIn('a password from an admin')).user.id).toBe(id);
	});

	it('sorts by who has two-factor authentication', async () => {
		await connection.db.insert(user).values(
			['a', 'b', 'c'].map((id) => ({
				id,
				name: id,
				email: `${id}@example.test`,
				role: 'visitor',
				// Null for accounts that are older than this.
				twoFactorEnabled: id === 'b' ? true : id === 'a' ? null : false
			}))
		);
		const sorted = async (sort: string) =>
			(await visitors.list({ search: '', page: 1, sort })).items.map((found) => found.twoFactor);
		expect(await sorted('-two-factor')).toEqual([true, false, false]);
		expect(await sorted('two-factor')).toEqual([false, false, true]);

		await connection.db.update(user).set({ role: 'editor' });
		const { items } = await users.list({ search: '', page: 1, sort: '-two-factor' });
		expect(items.map(({ id }) => id)).toEqual(['b', 'a', 'c']);
	});

	it('does not stop the first admin from signing up', async () => {
		const auth = createAuthService(connection.db, options);
		await visitors.signUp('grace@example.test');
		await visitors.createAccount({ ...account, token: readToken() });
		expect(await auth.hasUsers()).toBe(false);
		expect(await auth.createFirstAdmin({ ...account, email: 'ada@example.test' })).toBe(true);
		expect(await auth.createFirstAdmin({ ...account, email: 'eve@example.test' })).toBe(false);
	});

	it('lets a visitor who is invited use the admin panel', async () => {
		await visitors.signUp('grace@example.test');
		await visitors.createAccount({ ...account, token: readToken() });
		expect(await users.invite({ email: 'grace@example.test', role: 'editor' })).toEqual({
			email: 'grace@example.test',
			upgraded: true
		});
		expect(await findRole('grace@example.test')).toBe('editor');
	});

	it('keeps an invitation for someone who signs up on the site instead', async () => {
		await users.invite({ email: 'linus@example.test', role: 'editor' });
		await visitors.signUp('linus@example.test');
		// Signing up alone changes nothing, as anyone can do that.
		expect(await connection.db.select().from(invitations)).toHaveLength(1);
		await visitors.createAccount({ ...account, token: readToken() });
		expect(await findRole('linus@example.test')).toBe('editor');
		expect(await connection.db.select().from(invitations)).toEqual([]);
	});
});

it('says what is wrong with the options', () => {
	expect(() => checkVisitorOptions({ ...options, email: undefined })).toThrow('needs `email`');
	for (const signInPath of ['login', '//evil.test', '/_/admin/login', '']) {
		expect(() =>
			checkVisitorOptions({ ...options, visitors: { ...visitorPaths, signInPath } })
		).toThrow('visitors.signInPath');
	}
	expect(() => checkVisitorOptions(options)).not.toThrow();
	expect(() => checkVisitorOptions({ ...options, visitors: undefined })).not.toThrow();
});
