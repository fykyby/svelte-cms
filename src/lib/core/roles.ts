import * as v from 'valibot';
import { m } from '../paraglide/messages.js';
import { isPermission } from './permissions.js';

/** What users with it can do in the admin panel. */
export interface Role {
	id: string;
	name: string;
	permissions: string[];
}

/** A row in the list of roles. */
export interface RoleSummary extends Role {
	/** How many people have it, those who were invited included. */
	users: number;
}

const name = v.pipe(
	v.string(m.enter_a_name_for_it),
	v.trim(),
	v.nonEmpty(m.enter_a_name_for_it),
	v.maxLength(50, m.use_at_most_50_characters),
	v.check((name) => name.toLowerCase() !== 'admin', m.there_is_already_a_role_with_this)
);

export const roleIdSchema = v.object({ id: v.pipe(v.string(), v.nonEmpty(), v.maxLength(100)) });

export const createRoleSchema = v.object({
	name,
	/** The id of a role whose permissions the new one starts with. */
	copyOf: v.optional(roleIdSchema.entries.id)
});

export const saveRoleSchema = v.object({
	...roleIdSchema.entries,
	name,
	/** As JSON, as they are many. */
	permissions: v.pipe(
		v.string(),
		v.parseJson(),
		v.array(v.pipe(v.string(), v.maxLength(300), v.check(isPermission, m.unknown_permission))),
		v.maxLength(1000)
	)
});
