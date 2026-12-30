import { form, query, requested } from '$app/server';
import { listSchema } from '../core/pagination.js';
import {
	changeRoleSchema,
	invitationIdSchema,
	inviteUserSchema,
	userIdSchema
} from '../core/users.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireAdmin } from '../server/guard.js';
import { MAX_REFRESHES } from '../server/pagination.js';

/** The users, and those who were invited. */
export const listUsers = query(listSchema, async (options) => {
	await requireAdmin();
	return (await getServices()).users.list(options);
});

// Send all of these forms with `.updates(listUsers)`. Only the browser knows which part is open.

export const inviteUser = form(inviteUserSchema, async (input, issue) => {
	await requireAdmin();
	const sent = await orInvalid((await getServices()).users.invite(input), issue.email);
	await requested(listUsers, MAX_REFRESHES).refreshAll();
	return sent;
});

export const renewInvitation = form(invitationIdSchema, async ({ id }) => {
	await requireAdmin();
	const sent = await orInvalid((await getServices()).users.renewInvitation(id));
	await requested(listUsers, MAX_REFRESHES).refreshAll();
	return sent;
});

export const cancelInvitation = form(invitationIdSchema, async ({ id }) => {
	await requireAdmin();
	await (await getServices()).users.cancelInvitation(id);
	await requested(listUsers, MAX_REFRESHES).refreshAll();
	return { id };
});

export const changeRole = form(changeRoleSchema, async ({ id, role }) => {
	const admin = await requireAdmin();
	await orInvalid((await getServices()).users.changeRole(id, role, admin));
	await requested(listUsers, MAX_REFRESHES).refreshAll();
	return { id };
});

export const removeUser = form(userIdSchema, async ({ id }) => {
	const admin = await requireAdmin();
	await orInvalid((await getServices()).users.remove(id, admin));
	await requested(listUsers, MAX_REFRESHES).refreshAll();
	return { id };
});
