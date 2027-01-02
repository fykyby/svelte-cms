import { error } from '@sveltejs/kit';
import * as v from 'valibot';
import { form, query } from '$app/server';
import { m } from '../paraglide/messages.js';
import { createRoleSchema, roleIdSchema, saveRoleSchema } from '../core/roles.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireAdmin } from '../server/guard.js';

/** The roles that admins made, apart from that of admins. */
export const listRoles = query(async () => {
	await requireAdmin();
	return (await getServices()).roles.list();
});

export const getRole = query(v.string(), async (id) => {
	await requireAdmin();
	const role = await (await getServices()).roles.get(id);

	if (!role) error(404, m.role_not_found());
	return role;
});

export const createRole = form(createRoleSchema, async (input, issue) => {
	await requireAdmin();
	const id = await orInvalid((await getServices()).roles.create(input), issue.name);
	await listRoles().refresh();
	return { id };
});

/** Works at once, for everyone who has the role. */
export const saveRole = form(saveRoleSchema, async (input, issue) => {
	await requireAdmin();
	await orInvalid((await getServices()).roles.save(input), issue.name);
	await Promise.all([listRoles().refresh(), getRole(input.id).refresh()]);
	return { id: input.id };
});

/** Refused while someone has the role. */
export const deleteRole = form(roleIdSchema, async ({ id }) => {
	await requireAdmin();
	await orInvalid((await getServices()).roles.delete(id));
	await listRoles().refresh();
	return { id };
});
