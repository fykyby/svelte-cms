import * as v from 'valibot';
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
	v.string('Enter a name'),
	v.trim(),
	v.nonEmpty('Enter a name'),
	v.maxLength(50, 'Use at most 50 characters'),
	v.check((name) => name.toLowerCase() !== 'admin', 'There is already a role with this name')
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
		v.array(v.pipe(v.string(), v.maxLength(300), v.check(isPermission, 'Unknown permission'))),
		v.maxLength(1000)
	)
});
