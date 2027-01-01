import * as v from 'valibot';
import { newPassword } from './credentials.js';

/** Admins also manage the users, the site settings and the SEO settings. Everything else is open to both. */
export const USER_ROLES = ['editor', 'admin'] as const;

export type UserRole = (typeof USER_ROLES)[number];

/** Undefined for users without one of these roles, who have no access to the admin panel. */
export const readRole = (role: unknown): UserRole | undefined =>
	USER_ROLES.find((known) => known === role);

/**
 * The role of people with an account on the site. It isn't one of the above, so that they can never
 * use the admin panel.
 */
export const VISITOR_ROLE = 'visitor';

/** Someone who is logged in on the site: a visitor, or someone who can use the admin panel. */
export interface SiteUser {
	id: string;
	name: string;
	email: string;
	role: UserRole | typeof VISITOR_ROLE;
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
	role: UserRole;
}

/** A row in the list of users: one of them, or someone who was invited. */
export interface UserSummary {
	id: string;
	/** Missing until someone who was invited creates their account. */
	name?: string;
	email: string;
	role: UserRole;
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
	v.string('Enter an email address'),
	v.trim(),
	v.nonEmpty('Enter an email address'),
	v.email('Enter a valid email address'),
	v.toLowerCase()
);

const role = v.picklist(USER_ROLES, 'Choose a role');

export const inviteUserSchema = v.object({ email, role });

export const invitationIdSchema = v.object({ id: v.pipe(v.string(), v.uuid()) });

export const userIdSchema = v.object({ id: v.string() });

export const updateVisitorSchema = v.object({
	id: v.string(),
	name: v.pipe(v.string('Enter a name'), v.trim(), v.nonEmpty('Enter a name')),
	email
});

export const updateUserSchema = v.object({ ...updateVisitorSchema.entries, role });

export const setUserPasswordSchema = v.object({ id: v.string(), _password: newPassword });
