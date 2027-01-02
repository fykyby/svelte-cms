import { eq, sql } from 'drizzle-orm';
import { m } from '../../paraglide/messages.js';
import { ContentError } from '../../core/content.js';
import type { Role, RoleSummary } from '../../core/roles.js';
import { ADMIN_ROLE } from '../../core/users.js';
import type { Database } from '../db/index.js';
import { invitations, roles, user } from '../db/schema.js';
import { isUniqueViolation, NameError } from './errors.js';

export type RoleService = ReturnType<typeof createRoleService>;

/** The roles that admins make. That of admins isn't one of them, as nobody can change it. */
export function createRoleService(db: Database) {
	async function get(id: string): Promise<Role | undefined> {
		const [role] = await db
			.select({ id: roles.id, name: roles.name, permissions: roles.permissions })
			.from(roles)
			.where(eq(roles.id, id));
		return role;
	}

	return {
		get,

		/** By name. There are few, so they have no pages. */
		async list(): Promise<RoleSummary[]> {
			const count = sql<number>`count(*)::int`;
			const [found, users, invited] = await Promise.all([
				db
					.select({ id: roles.id, name: roles.name, permissions: roles.permissions })
					.from(roles)
					.orderBy(sql`lower(${roles.name})`),
				db.select({ role: user.role, count }).from(user).groupBy(user.role),
				db.select({ role: invitations.role, count }).from(invitations).groupBy(invitations.role)
			]);
			return found.map((role) => ({
				...role,
				users: [...users, ...invited]
					.filter((row) => row.role === role.id)
					.reduce((total, row) => total + row.count, 0)
			}));
		},

		/** Without permissions, or with those of another role. Returns its id. */
		async create({ name, copyOf }: { name: string; copyOf?: string }): Promise<string> {
			const id = crypto.randomUUID();
			const copied = copyOf === undefined ? undefined : await get(copyOf);
			if (copyOf !== undefined && !copied) throw gone();
			await orTaken(db.insert(roles).values({ id, name, permissions: copied?.permissions ?? [] }));
			return id;
		},

		/** Works at once, for everyone who has it. */
		async save({ id, name, permissions }: Role): Promise<void> {
			const saved = await orTaken(
				db
					.update(roles)
					.set({ name, permissions: [...new Set(permissions)].sort() })
					.where(eq(roles.id, id))
					.returning({ id: roles.id })
			);
			if (!saved.length) throw gone();
		},

		/** Refused while someone has it, or was invited with it. */
		async delete(id: string): Promise<void> {
			await db.transaction(async (tx) => {
				// Waits for those who are just getting it, and makes later ones wait: see `requireRole`.
				await tx.select({ id: roles.id }).from(roles).where(eq(roles.id, id)).for('update');
				const [users, invited] = [
					await tx.$count(user, eq(user.role, id)),
					await tx.$count(invitations, eq(invitations.role, id))
				];
				if (users + invited) {
					throw new ContentError(m.someone_has_this_role_or_was_invited());
				}
				await tx.delete(roles).where(eq(roles.id, id));
			});
		}
	};
}

/** Before someone gets a role. Keeps it from being deleted until the transaction ends. */
export async function requireRole(tx: Pick<Database, 'select'>, id: string): Promise<void> {
	if (id === ADMIN_ROLE) return;
	const [role] = await tx.select({ id: roles.id }).from(roles).where(eq(roles.id, id)).for('share');
	if (!role) throw gone();
}

const gone = () => new ContentError(m.this_role_no_longer_exists());

async function orTaken<T>(saving: Promise<T>): Promise<T> {
	try {
		return await saving;
	} catch (error) {
		if (isUniqueViolation(error)) throw new NameError(m.there_is_already_a_role_with_this());
		throw error;
	}
}
