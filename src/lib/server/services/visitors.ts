import { and, eq, lt, sql } from 'drizzle-orm';
import { m } from '../../paraglide/messages.js';
import { ContentError } from '../../core/content.js';
import type { ListQuery, Paginated } from '../../core/pagination.js';
import { VISITOR_ROLE, type VisitorSummary } from '../../core/users.js';
import type { AuthOptions } from '../auth.js';
import type { Database } from '../db/index.js';
import { invitations, media, signUps, user } from '../db/schema.js';
import { paginate } from '../pagination.js';
import { contains } from '../search.js';
import { sortBy } from '../sorting.js';
import { writeVisitorEmail } from '../visitors.js';
import { changeAccount, createAccount, createToken, isOpen } from './users.js';

export type VisitorService = ReturnType<typeof createVisitorService>;

const isVisitor = eq(user.role, VISITOR_ROLE);

/** The accounts of visitors: how they get one, and what admins can do with them. */
export function createVisitorService(db: Database, options: AuthOptions) {
	const { origin, email: sender, visitors: site } = options;

	return {
		/** What the app says about them. Undefined if visitors can't have accounts. */
		options: site,

		/**
		 * Emails someone a link to create an account. Says nothing about whether there already is one: only
		 * who reads the emails of that address finds out.
		 */
		async signUp(address: string): Promise<void> {
			if (!site || !sender) throw new Error("Visitors can't have accounts on this site");
			const email = address.toLowerCase();
			await db.delete(signUps).where(lt(signUps.expiresAt, new Date()));

			const [existing] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
			const link = new URL(existing ? site.signInPath : site.signUpPath, origin);
			if (!existing) {
				const { token, values } = createToken(1);
				await db
					.insert(signUps)
					.values({ email, ...values })
					.onConflictDoUpdate({ target: signUps.email, set: values });
				link.searchParams.set('token', token);
			}

			// Doesn't wait, like the link to reset a password: a slower answer would say something.
			const write = writeVisitorEmail(site, existing ? 'existingAccount' : 'signUp');
			sender.send(write(email, link.href)).catch((error: unknown) => {
				console.error('The CMS could not send an email:', error);
			});
		},

		/** Whose link it is. Undefined if it doesn't work, or no longer. */
		async findSignUp(token: string): Promise<{ email: string } | undefined> {
			const [found] = await db
				.select({ email: signUps.email })
				.from(signUps)
				.where(isOpen(token, signUps));
			return found;
		},

		/**
		 * Creates the account that a link is for. Returns its email, if the link works. Someone who was
		 * also invited to the admin panel can use that at once.
		 */
		createAccount({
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
				const [found] = await tx
					.delete(signUps)
					.where(isOpen(token, signUps))
					.returning({ email: signUps.email });
				if (!found) return;

				const { email } = found;
				const [invitation] = await tx
					.delete(invitations)
					.where(eq(invitations.email, email))
					.returning({ role: invitations.role, expiresAt: invitations.expiresAt });
				const isInvited = invitation && invitation.expiresAt > new Date();
				await createAccount(
					tx,
					options,
					{ name, email, password },
					isInvited ? invitation.role : VISITOR_ROLE
				);
				return { email };
			});
		},

		/** The visitors with an account, by default the newest first. */
		list({ search, page, sort }: ListQuery): Promise<Paginated<VisitorSummary>> {
			const filter = and(isVisitor, contains(search, user.name, user.email));
			return paginate(page, db.$count(user, filter), ({ limit, offset }) =>
				db
					.select({
						id: user.id,
						name: user.name,
						email: user.email,
						createdAt: user.createdAt,
						suspended: user.suspended,
						twoFactor: sql<boolean>`${user.twoFactorEnabled} is true`,
						uploads: db.$count(media, eq(media.owner, user.id))
					})
					.from(user)
					.where(filter)
					.orderBy(
						...sortBy(sort, {
							name: sql`lower(${user.name})`,
							email: user.email,
							created: user.createdAt,
							'two-factor': sql`${user.twoFactorEnabled} is true`,
							uploads: sql`(${db.$count(media, eq(media.owner, user.id))})`
						}),
						sql`${user.createdAt} desc`,
						user.id
					)
					.limit(limit)
					.offset(offset)
			);
		},

		/** Changes an account at once. Nobody confirms a new email: the admin vouches for it. */
		async update(id: string, { name, email }: { name: string; email: string }): Promise<void> {
			await changeAccount(db, id, isVisitor, { name, email });
		},

		/** Deletes an account, which also ends its sessions. Items and files that belong to it stay. */
		async remove(id: string): Promise<void> {
			const removed = await db
				.delete(user)
				.where(and(eq(user.id, id), isVisitor))
				.returning({ id: user.id });
			if (!removed.length) throw new ContentError(m.this_account_no_longer_exists());
		}
	};
}
