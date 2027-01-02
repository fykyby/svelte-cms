import { createHash, randomBytes } from 'node:crypto';
import { and, asc, eq, gt, inArray, like, or, sql, type SQL } from 'drizzle-orm';
import { unionAll } from 'drizzle-orm/pg-core';
import { m } from '../../paraglide/messages.js';
import { ContentError } from '../../core/content.js';
import type { ListQuery, Paginated } from '../../core/pagination.js';
import { INVITATION_PATH } from '../../core/paths.js';
import {
	INVITATION_DAYS,
	ADMIN_ROLE,
	VISITOR_ROLE,
	type CmsUser,
	type SiteUser,
	type SentInvitation,
	type UserSummary
} from '../../core/users.js';
import { createAuth, type AuthOptions } from '../auth.js';
import type { Database } from '../db/index.js';
import {
	account,
	invitations,
	roles,
	session,
	signUps,
	twoFactor,
	user,
	verification
} from '../db/schema.js';
import { getLanguage } from '../../core/language.js';
import { invitationEmail } from '../email/messages.js';
import { paginate } from '../pagination.js';
import { contains } from '../search.js';
import { sortBy } from '../sorting.js';
import { FieldError, isUniqueViolation } from './errors.js';
import { requireRole } from './roles.js';

export type UserService = ReturnType<typeof createUserService>;

/** Other users have nothing to do with the admin panel, so it doesn't show or change them. */
export const canUseAdmin = sql`(${user.role} = ${ADMIN_ROLE} or ${user.role} in (select ${roles.id} from ${roles}))`;

/** Those who can use the admin panel, and visitors. */
const hasAccount = or(canUseAdmin, eq(user.role, VISITOR_ROLE));

/** Only call this in a transaction. */
export async function createAccount(
	tx: Database,
	options: AuthOptions,
	input: { name: string; email: string; password: string },
	role: SiteUser['role']
): Promise<void> {
	const auth = createAuth(tx, options, { allowSignUp: true });
	const created = await auth.api.signUpEmail({ body: input });

	// If someone has the email, Better Auth makes up a user instead of failing.
	const saved = await tx
		.update(user)
		.set({ role })
		.where(eq(user.id, created.user.id))
		.returning({ id: user.id });
	if (!saved.length) throw new ContentError(m.there_is_already_an_account_with_this());
}

export function createUserService(db: Database, options: AuthOptions) {
	return {
		/** The users, by name, after those who were invited. */
		async list({ search, page, sort }: ListQuery): Promise<Paginated<UserSummary>> {
			const people = unionAll(
				db
					.select({
						id: sql<string>`${user.id}`.as('id'),
						name: sql<string | null>`${user.name}`.as('name'),
						email: sql<string>`${user.email}`.as('email'),
						role: sql<string>`${user.role}`.as('role'),
						suspended: sql<boolean>`${user.suspended}`.as('suspended'),
						twoFactor: sql<boolean>`${user.twoFactorEnabled} is true`.as('two_factor'),
						invitation: sql<UserSummary['invitation'] | null>`null::text`.as('invitation')
					})
					.from(user)
					.where(and(canUseAdmin, contains(search, user.name, user.email))),
				db
					.select({
						id: sql<string>`${invitations.id}::text`.as('id'),
						name: sql<string | null>`null::text`.as('name'),
						email: sql<string>`${invitations.email}`.as('email'),
						role: sql<string>`${invitations.role}`.as('role'),
						suspended: sql<boolean>`false`.as('suspended'),
						twoFactor: sql<boolean>`false`.as('two_factor'),
						invitation: sql<
							UserSummary['invitation'] | null
						>`case when ${invitations.expiresAt} > now() then 'pending' else 'expired' end`.as(
							'invitation'
						)
					})
					.from(invitations)
					.where(contains(search, invitations.email))
			).as('people');
			// With names of their own, as `people` has an `id` and a `name` too.
			const names = db
				.select({
					roleId: sql<string>`${roles.id}`.as('role_id'),
					name: sql<string>`${roles.name}`.as('role_name')
				})
				.from(roles)
				.as('names');
			const roleName = sql<string>`coalesce(${names.name}, 'Admin')`;

			const list = await paginate(page, db.$count(people), ({ limit, offset }) =>
				db
					.select({
						id: people.id,
						name: people.name,
						email: people.email,
						role: people.role,
						roleName,
						suspended: people.suspended,
						twoFactor: people.twoFactor,
						invitation: people.invitation
					})
					.from(people)
					.leftJoin(names, eq(names.roleId, people.role))
					.orderBy(
						...sortBy(sort, {
							name: sql`lower(${people.name})`,
							email: sql`${people.email}`,
							role: sql`lower(${roleName})`,
							'two-factor': sql`${people.twoFactor}`
						}),
						sql`${people.name} is not null`,
						sql`lower(${people.name})`,
						asc(people.email)
					)
					.limit(limit)
					.offset(offset)
			);
			return {
				...list,
				items: list.items.map(({ name, invitation, ...row }) => ({
					...row,
					...(name !== null && { name }),
					...(invitation && { invitation })
				}))
			};
		},

		/**
		 * Lets someone create an account. Emails them the link, or returns it if that isn't possible. A
		 * visitor who has one can use the admin panel with it at once.
		 */
		async invite({ email, role }: { email: string; role: string }): Promise<SentInvitation> {
			const [taken] = await db
				.select({ id: user.id, role: user.role, suspended: user.suspended })
				.from(user)
				.where(eq(user.email, email));
			if (taken?.role === VISITOR_ROLE && taken.suspended) {
				throw new FieldError(m.this_person_has_a_suspended_account_on());
			}
			// They already proved that they read these emails, and have a password.
			if (taken?.role === VISITOR_ROLE) {
				await db.transaction(async (tx) => {
					await requireRole(tx, role);
					await tx.update(user).set({ role }).where(eq(user.id, taken.id));
					await tx.delete(invitations).where(eq(invitations.email, email));
				});
				return { email, upgraded: true };
			}
			if (taken) throw new FieldError(m.there_is_already_a_user_with_this());

			const { token, values } = createToken();
			const saved = await db.transaction(async (tx) => {
				await requireRole(tx, role);
				return tx
					.insert(invitations)
					.values({ email, role, ...values })
					.onConflictDoNothing()
					.returning({ id: invitations.id });
			});
			if (!saved.length) throw new FieldError(m.this_person_has_already_been_invited());

			return send(email, token);
		},

		/** Makes a new link for an invitation. The old one stops working. */
		async renewInvitation(id: string): Promise<SentInvitation> {
			const { token, values } = createToken();
			const [saved] = await db
				.update(invitations)
				.set(values)
				.where(eq(invitations.id, id))
				.returning({ email: invitations.email });
			if (!saved) throw new ContentError(m.this_invitation_was_already_used_or_canceled());

			return send(saved.email, token);
		},

		async cancelInvitation(id: string): Promise<void> {
			await db.delete(invitations).where(eq(invitations.id, id));
		},

		/** Who a link is for. Undefined if it doesn't work, or no longer. */
		async findInvitation(token: string): Promise<{ email: string } | undefined> {
			const [invitation] = await db
				.select({ email: invitations.email })
				.from(invitations)
				.where(isOpen(token));
			return invitation;
		},

		/** Creates the account of someone who was invited. Returns its email, if the link works. */
		acceptInvitation({
			token,
			name,
			password
		}: {
			token: string;
			name: string;
			password: string;
		}): Promise<{ email: string } | undefined> {
			return db.transaction(async (tx) => {
				// Whoever uses the same link at the same moment waits here, and then finds nothing.
				const [invitation] = await tx
					.delete(invitations)
					.where(isOpen(token))
					.returning({ email: invitations.email, role: invitations.role });
				if (!invitation) return;

				const { email, role } = invitation;
				await createAccount(tx, options, { name, email, password }, role);
				return { email };
			});
		},

		/**
		 * Changes someone else's account at once. Nobody confirms a new email, as with an invitation: the
		 * admin vouches for it, also when the user can no longer read the old one.
		 */
		async update(
			id: string,
			{ name, email, role }: { name: string; email: string; role: string },
			by: CmsUser
		): Promise<void> {
			if (id === by.id) throw new ContentError(m.change_your_own_account_on_the_account());

			await changeAccount(db, id, canUseAdmin, { name, email, role });
		},

		/** Sets a new password for another user or a visitor, and signs them out everywhere. */
		async setPassword(id: string, password: string, by: CmsUser): Promise<void> {
			if (id === by.id) throw new ContentError(m.change_your_own_password_on_the_account());

			const context = await createAuth(db, options).$context;
			const hashed = await context.password.hash(password);
			await db.transaction(async (tx) => {
				const allowed = tx
					.select({ id: user.id })
					.from(user)
					.where(and(eq(user.id, id), hasAccount));
				const saved = await tx
					.update(account)
					.set({ password: hashed })
					.where(and(inArray(account.userId, allowed), eq(account.providerId, 'credential')))
					.returning({ id: account.id });
				if (!saved.length) throw new ContentError(m.this_account_no_longer_exists());

				await tx.delete(session).where(eq(session.userId, id));
				await deleteResetLinks(tx, id);
			});
		},

		/**
		 * Keeps someone else from logging in, or lets them again, and logs them out everywhere. For those
		 * who can use the admin panel, and for visitors. Nothing else about the account changes.
		 */
		async setSuspended(id: string, suspended: boolean, by: CmsUser): Promise<void> {
			if (id === by.id) throw new ContentError(m.you_cant_suspend_yourself());

			await db.transaction(async (tx) => {
				if (suspended) await keepAnAdmin(tx, id);
				const saved = await tx
					.update(user)
					.set({ suspended })
					.where(and(eq(user.id, id), hasAccount))
					.returning({ id: user.id });
				if (!saved.length) throw new ContentError(m.this_account_no_longer_exists());
				if (suspended) await tx.delete(session).where(eq(session.userId, id));
			});
		},

		/**
		 * Lets someone else log in with only their password, such as after they lost their phone and their
		 * backup codes. They can turn two-factor authentication on again. For users and visitors.
		 */
		async removeTwoFactor(id: string, by: CmsUser): Promise<void> {
			if (id === by.id) throw new ContentError(m.turn_off_your_own_on_the_account());

			await db.transaction(async (tx) => {
				const saved = await tx
					.update(user)
					.set({ twoFactorEnabled: false })
					.where(and(eq(user.id, id), hasAccount))
					.returning({ id: user.id });
				if (!saved.length) throw new ContentError(m.this_account_no_longer_exists());
				await tx.delete(twoFactor).where(eq(twoFactor.userId, id));
			});
		},

		/** Deletes an account, which also ends its sessions. What the user wrote stays. */
		async remove(id: string, by: CmsUser): Promise<void> {
			if (id === by.id) throw new ContentError(m.you_cant_remove_yourself());

			await db.transaction(async (tx) => {
				await keepAnAdmin(tx, id);
				await tx.delete(user).where(and(eq(user.id, id), canUseAdmin));
			});
		}
	};

	async function send(email: string, token: string): Promise<SentInvitation> {
		const url = new URL(INVITATION_PATH, options.origin);
		url.searchParams.set('token', token);
		const link = url.href;
		if (!options.email) return { email, link };

		try {
			await options.email.send(invitationEmail(email, link, getLanguage()));
			return { email };
		} catch (error) {
			console.error('The CMS could not send an email:', error);
			return { email, link };
		}
	}
}

/**
 * Fails if nobody could manage the users any more, which admins who are suspended can't. That takes two
 * admins who remove or suspend each other at the same moment: they take turns here, as this locks the
 * rows of all admins.
 */
async function keepAnAdmin(tx: Pick<Database, 'select'>, id: string, role?: string): Promise<void> {
	if (role === ADMIN_ROLE) return;
	const admins = await tx
		.select({ id: user.id })
		.from(user)
		.where(and(eq(user.role, ADMIN_ROLE), eq(user.suspended, false)))
		.orderBy(user.id)
		.for('update');
	if (!admins.some((admin) => admin.id !== id)) {
		throw new ContentError(m.there_has_to_be_at_least_one());
	}
}

/**
 * Changes the account of a user or a visitor at once, if it is one of those that the filter allows. Ends
 * the links to reset the password that went to an old email.
 */
export async function changeAccount(
	db: Database,
	id: string,
	allowed: SQL,
	values: { name: string; email: string; role?: string }
): Promise<void> {
	try {
		await db.transaction(async (tx) => {
			if (values.role) {
				await requireRole(tx, values.role);
				await keepAnAdmin(tx, id, values.role);
			}
			const [current] = await tx
				.select({ email: user.email })
				.from(user)
				.where(and(eq(user.id, id), allowed))
				.for('update');
			if (!current) throw new ContentError(m.this_account_no_longer_exists());

			const isNewEmail = values.email !== current.email;
			await tx
				.update(user)
				.set({ ...values, ...(isNewEmail && { emailVerified: false }) })
				.where(eq(user.id, id));
			if (isNewEmail) await deleteResetLinks(tx, id);
		});
	} catch (error) {
		if (isUniqueViolation(error)) throw new FieldError(m.another_account_has_this_email());
		throw error;
	}
}

/** Makes the links to reset a password that a user already got stop working. */
async function deleteResetLinks(tx: Pick<Database, 'delete'>, id: string): Promise<void> {
	await tx
		.delete(verification)
		.where(and(eq(verification.value, id), like(verification.identifier, 'reset-password:%')));
}

export function createToken(days = INVITATION_DAYS) {
	const token = randomBytes(32).toString('base64url');
	const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
	return { token, values: { tokenHash: hash(token), expiresAt } };
}

/** Random tokens are too long to guess, so they need no slow hash like passwords do. */
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export const isOpen = (token: string, table: typeof invitations | typeof signUps = invitations) =>
	and(eq(table.tokenHash, hash(token)), gt(table.expiresAt, new Date()));
