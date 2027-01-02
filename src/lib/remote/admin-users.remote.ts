import { error } from '@sveltejs/kit';
import { form, query, requested } from '$app/server';
import { m } from '../paraglide/messages.js';
import { listSchema } from '../core/pagination.js';
import {
	invitationIdSchema,
	inviteUserSchema,
	setUserPasswordSchema,
	updateUserSchema,
	updateVisitorSchema,
	userIdSchema
} from '../core/users.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireAdmin, requireEditor, requirePermission } from '../server/guard.js';
import { MAX_REFRESHES } from '../server/pagination.js';

/** The users, and those who were invited. */
export const listUsers = query(listSchema, async (options) => {
	await requirePermission('users.view');
	return (await getServices()).users.list(options);
});

// Send the forms that change the list with `.updates(listUsers)`. Only the browser knows which part is open.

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

export const updateUser = form(updateUserSchema, async ({ id, ...input }, issue) => {
	const admin = await requireAdmin();
	await orInvalid((await getServices()).users.update(id, input, admin), issue.email);
	await requested(listUsers, MAX_REFRESHES).refreshAll();
	return { id };
});

/** For users and visitors. Changes nothing in their lists, so send it with an empty `.updates()`. */
export const setUserPassword = form(setUserPasswordSchema, async ({ id, _password: password }) => {
	const admin = await requireAdmin();
	await orInvalid((await getServices()).users.setPassword(id, password, admin));
	return { id };
});

export const removeUser = form(userIdSchema, async ({ id }) => {
	const admin = await requireAdmin();
	await orInvalid((await getServices()).users.remove(id, admin));
	await requested(listUsers, MAX_REFRESHES).refreshAll();
	return { id };
});

// For users and visitors, so send them with `.updates(…)` of the list that is open.

/** Keeps someone from logging in, and logs them out everywhere. */
export const suspendAccount = form(userIdSchema, async ({ id }) => {
	const admin = await requireAdmin();
	await orInvalid((await getServices()).users.setSuspended(id, true, admin));
	await refreshAccounts();
	return { id };
});

export const unsuspendAccount = form(userIdSchema, async ({ id }) => {
	const admin = await requireAdmin();
	await orInvalid((await getServices()).users.setSuspended(id, false, admin));
	await refreshAccounts();
	return { id };
});

/** Lets someone log in without a code again, such as after they lost their phone. */
export const removeTwoFactor = form(userIdSchema, async ({ id }) => {
	const admin = await requireAdmin();
	await orInvalid((await getServices()).users.removeTwoFactor(id, admin));
	await refreshAccounts();
	return { id };
});

/** Refreshes only the list that the browser asked for. */
async function refreshAccounts(): Promise<void> {
	await requested(listUsers, MAX_REFRESHES).refreshAll();
	await requested(listVisitors, MAX_REFRESHES).refreshAll();
}

/** Whether visitors can have an account. */
export const hasVisitors = query(async () => {
	await requireEditor();
	return !!(await getServices()).visitors.options;
});

/** The visitors with an account. */
export const listVisitors = query(listSchema, async (options) => {
	await requirePermission('users.view');
	const { visitors } = await getServices();
	if (!visitors.options) error(404, m.page_not_found());
	return visitors.list(options);
});

export const updateVisitor = form(updateVisitorSchema, async ({ id, ...input }, issue) => {
	await requireAdmin();
	await orInvalid((await getServices()).visitors.update(id, input), issue.email);
	await requested(listVisitors, MAX_REFRESHES).refreshAll();
	return { id };
});

export const removeVisitor = form(userIdSchema, async ({ id }) => {
	await requireAdmin();
	await orInvalid((await getServices()).visitors.remove(id));
	await requested(listVisitors, MAX_REFRESHES).refreshAll();
	return { id };
});
