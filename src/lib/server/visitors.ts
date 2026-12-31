import { isReservedPath } from '../core/paths.js';
import type { AuthOptions } from './auth.js';
import { prepareEmail, type AppEmail } from './email/app-email.js';
import {
	confirmEmailEmail,
	existingAccountEmail,
	passwordResetEmail,
	signUpEmail
} from './email/messages.js';
import type { EmailMessage } from './email/sender.js';

/** The emails that visitors get, and what each has a link to. */
const EMAILS = {
	/** To create an account. */
	signUp: signUpEmail,
	/** To log in, for someone who wants an account but has one. */
	existingAccount: existingAccountEmail,
	/** To choose a new password. */
	resetPassword: passwordResetEmail,
	/** To confirm a new email. */
	confirmEmail: confirmEmailEmail
};

type VisitorEmail = keyof typeof EMAILS;

export interface VisitorOptions {
	/** The page to log in, like `/login`. `cms.auth.requireUser` sends visitors there. */
	signInPath: string;
	/**
	 * Where the email to sign up leads, with `?token=…`, to choose a name and a password. Like the ones
	 * below, it can be the page that sent the email: without a token, that shows its first step.
	 */
	signUpPath: string;
	/** Where the email to reset a password leads, with `?token=…`, to choose a new one. */
	resetPasswordPath: string;
	/**
	 * Where the email to a new address leads, with `?token=…`, to confirm it. Not a page that is only for
	 * visitors who are logged in, as they may open it on another device.
	 */
	confirmEmailPath: string;
	/** Texts of your own for the emails, such as in another language. The others stay in English. */
	emails?: {
		[Name in VisitorEmail]?: (link: string) => Pick<AppEmail, 'subject' | 'text' | 'html'>;
	};
}

/** Returns what writes an email to a visitor: the app, or the CMS. */
export const writeVisitorEmail =
	({ emails = {} }: VisitorOptions, name: VisitorEmail) =>
	(to: string, link: string): EmailMessage => {
		const write = emails[name];
		return write ? prepareEmail({ ...write(link), to }) : EMAILS[name](to, link);
	};

/** Says what is missing when the app starts, instead of when the first visitor signs up. */
export function checkVisitorOptions({ visitors, email }: AuthOptions): void {
	if (!visitors) return;
	if (!email) throw new Error('createCms: `visitors` needs `email`, to send them links');
	const { signInPath, signUpPath, resetPasswordPath, confirmEmailPath } = visitors;
	for (const [name, path] of Object.entries({
		signInPath,
		signUpPath,
		resetPasswordPath,
		confirmEmailPath
	})) {
		if (!/^\/(?!\/)/.test(path) || isReservedPath(path)) {
			throw new Error(
				`createCms: \`visitors.${name}\` has to be the path of a page, like "/login"`
			);
		}
	}
}
