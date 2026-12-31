import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import type { CmsUser } from '../../core/users.js';
import { session, user, verification } from '../db/schema.js';
import { createAuth } from '../auth.js';
import { createAccount, createUserService } from './users.js';

const ada: CmsUser = { id: 'ada', name: 'Ada', email: 'ada@example.test', role: 'admin' };
const linus: CmsUser = { id: 'linus', name: 'Linus', email: 'linus@example.test', role: 'editor' };
const changes = { name: 'Linus T.', email: 'new@example.test', role: 'admin' } as const;

const options = { origin: 'https://www.site.test', secret: 'the secret of the app' };

let connection: Awaited<ReturnType<typeof connectUnitDatabase>>;
let users: ReturnType<typeof createUserService>;

beforeAll(async () => {
	connection = await connectUnitDatabase('users');
	users = createUserService(connection.db, options);
}, 30_000);
afterAll(() => connection?.close());

beforeEach(async () => {
	const { db } = connection;
	await db.delete(verification);
	await db.delete(user);
	await db
		.insert(user)
		.values([ada, linus, { id: 'customer', name: 'Customer', email: 'c@example.test' }]);
	const expiresAt = new Date(Date.now() + 60_000);
	await db.insert(verification).values([
		{ id: '1', identifier: 'reset-password:a', value: linus.id, expiresAt },
		{ id: '2', identifier: 'reset-password:b', value: ada.id, expiresAt }
	]);
});

const find = async (id: string) =>
	(await connection.db.select().from(user)).find((saved) => saved.id === id);
const resetLinks = async () =>
	(await connection.db.select().from(verification)).map(({ value }) => value).sort();

it('changes a user, and ends the links that went to the old email', async () => {
	await users.update(linus.id, changes, ada);
	expect(await find(linus.id)).toMatchObject(changes);
	expect(await resetLinks()).toEqual([ada.id]);
});

it('keeps the links if the email stays', async () => {
	await users.update(linus.id, { ...changes, email: linus.email }, ada);
	expect(await resetLinks()).toEqual([ada.id, linus.id]);
});

it('refuses an email that someone else has', async () => {
	await expect(users.update(linus.id, { ...changes, email: ada.email }, ada)).rejects.toThrow(
		'Another user has this email'
	);
	expect(await find(linus.id)).toMatchObject(linus);
});

it('only changes others, who can use the admin panel', async () => {
	await expect(users.update(ada.id, changes, ada)).rejects.toThrow('your own account');
	await expect(users.update('customer', changes, ada)).rejects.toThrow('no longer exists');
});

it('sets a new password, and signs the user out everywhere', async () => {
	const { db } = connection;
	const { api } = createAuth(db, options);
	const email = 'grace@example.test';
	await createAccount(db, options, { name: 'Grace', email, password: 'old password' }, 'editor');
	const { user: grace } = await api.signInEmail({ body: { email, password: 'old password' } });
	const expiresAt = new Date(Date.now() + 60_000);
	await db
		.insert(verification)
		.values({ id: '3', identifier: 'reset-password:c', value: grace.id, expiresAt });

	await users.setPassword(grace.id, 'new password', ada);
	expect(await db.select().from(session)).toEqual([]);
	expect(await resetLinks()).toEqual([ada.id, linus.id]);
	await expect(api.signInEmail({ body: { email, password: 'old password' } })).rejects.toThrow();
	await api.signInEmail({ body: { email, password: 'new password' } });

	await expect(users.setPassword(ada.id, 'new password', ada)).rejects.toThrow('your own password');
	await db.update(user).set({ role: null }).where(eq(user.id, grace.id));
	await expect(users.setPassword(grace.id, 'other password', ada)).rejects.toThrow(
		'no longer exists'
	);
});

it('ends the sessions of a user who is removed', async () => {
	const { db } = connection;
	const expiresAt = new Date(Date.now() + 60_000);
	await db.insert(session).values([
		{ id: '1', token: 'a', userId: linus.id, expiresAt, updatedAt: new Date() },
		{ id: '2', token: 'b', userId: ada.id, expiresAt, updatedAt: new Date() }
	]);
	await users.remove(linus.id, ada);
	expect(await find(linus.id)).toBeUndefined();
	expect((await db.select().from(session)).map(({ userId }) => userId)).toEqual([ada.id]);
});

it('keeps at least one admin', async () => {
	await expect(users.update(ada.id, { ...changes, role: 'editor' }, linus)).rejects.toThrow(
		'at least one admin'
	);
});
