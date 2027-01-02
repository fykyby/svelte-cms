import * as v from 'valibot';
import { m } from '../paraglide/messages.js';
import { newPassword } from './credentials.js';
import type { Language } from './language.js';

/**
 * The role that can do everything, and the only one that manages users and roles. It isn't in the
 * database, so that nobody can change or delete it. The others are, and have an id.
 */
export const ADMIN_ROLE = 'admin';

/**
 * The role of people with an account on the site. It isn't in the database either, so that they can
 * never use the admin panel.
 */
export const VISITOR_ROLE = 'visitor';

/** Someone who is logged in on the site: a visitor, or someone who can use the admin panel. */
export interface SiteUser {
	id: string;
	name: string;
	email: string;
	/** `admin`, `visitor`, or the id of a role that admins made. That of the first one is `editor`. */
	role: string;
}

/** A row in the list of visitors. */
export interface VisitorSummary {
	id: string;
	name: string;
	email: string;
	createdAt: Date;
	/** Whether an admin keeps them from logging in. */
	suspended: boolean;
	/** Whether they log in with a code from an app, too. */
	twoFactor: boolean;
	/** How many files belong to them. */
	uploads: number;
}

/** Someone who can use the admin panel. */
export interface CmsUser {
	id: string;
	name: string;
	email: string;
	/** `admin`, or the id of another role. */
	role: string;
}

/** Someone who uses the admin panel, and what they can do there: see `can` in `permissions.ts`. */
export interface AdminUser extends CmsUser {
	/** Empty for admins, who need none. */
	permissions: readonly string[];
	/** The language they chose for the admin panel. Without one, it is that of their browser. */
	language?: Language;
}

/** A row in the list of users: one of them, or someone who was invited. */
export interface UserSummary {
	id: string;
	/** Missing until someone who was invited creates their account. */
	name?: string;
	email: string;
	/** `admin`, or the id of another role. */
	role: string;
	roleName: string;
	/** Whether an admin keeps them from logging in. */
	suspended: boolean;
	/** Whether they log in with a code from an app, too. */
	twoFactor: boolean;
	/** Only for those who were invited. */
	invitation?: 'pending' | 'expired';
}

/** How long the link of an invitation works. */
export const INVITATION_DAYS = 7;

/** What came of an invitation. */
export interface SentInvitation {
	email: string;
	/** For the admin to pass on. Only there if it wasn't emailed. */
	link?: string;
	/** They already had an account on the site, which can use the admin panel now. */
	upgraded?: true;
}

const email = v.pipe(
	v.string(m.enter_an_email_address),
	v.trim(),
	v.nonEmpty(m.enter_an_email_address),
	v.email(m.enter_a_valid_email_address),
	v.toLowerCase()
);

/** The server checks that there is such a role. */
const role = v.pipe(v.string(m.choose_a_role), v.nonEmpty(m.choose_a_role), v.maxLength(100));

export const inviteUserSchema = v.object({ email, role });

export const invitationIdSchema = v.object({ id: v.pipe(v.string(), v.uuid()) });

export const userIdSchema = v.object({ id: v.string() });

export const updateVisitorSchema = v.object({
	id: v.string(),
	name: v.pipe(v.string(m.enter_a_name), v.trim(), v.nonEmpty(m.enter_a_name)),
	email
});

export const updateUserSchema = v.object({ ...updateVisitorSchema.entries, role });

export const setUserPasswordSchema = v.object({ id: v.string(), _password: newPassword });
