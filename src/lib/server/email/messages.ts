import { INVITATION_DAYS } from '../../core/users.js';
import type { EmailMessage } from './sender.js';

/** Goes to the new address, which proves that the user can read its emails. */
export function confirmEmailEmail(to: string, link: string): EmailMessage {
	const { host } = new URL(link);
	const intro = `Someone wants to use this email address for their account on ${host}.`;
	const outro =
		"The link works for one hour. If this wasn't you, ignore this email: nothing changes.";

	return {
		to,
		subject: 'Confirm your new email',
		text: `${intro}\n\nConfirm it:\n${link}\n\n${outro}`,
		html: `<p>${intro}</p><p><a href="${link}">Confirm this email</a></p><p>${outro}</p>`
	};
}

export function passwordResetEmail(to: string, link: string): EmailMessage {
	const { host } = new URL(link);
	const intro = `Someone asked to reset the password of your account on ${host}.`;
	const outro =
		"The link works once, for one hour. If this wasn't you, ignore this email: your password stays the same.";

	return {
		to,
		subject: 'Reset your password',
		text: `${intro}\n\nChoose a new password:\n${link}\n\n${outro}`,
		html: `<p>${intro}</p><p><a href="${link}">Choose a new password</a></p><p>${outro}</p>`
	};
}

/** Goes to someone who wants an account on the site. */
export function signUpEmail(to: string, link: string): EmailMessage {
	const { host } = new URL(link);
	const intro = `Someone wants to create an account on ${host} with this email address.`;
	const outro =
		"The link works once, for one day. If this wasn't you, ignore this email: nothing happens.";

	return {
		to,
		subject: `Your account on ${host}`,
		text: `${intro}\n\nCreate your account:\n${link}\n\n${outro}`,
		html: `<p>${intro}</p><p><a href="${link}">Create your account</a></p><p>${outro}</p>`
	};
}

/** Goes to someone who wants an account, but has one. The site itself doesn't say so to anyone. */
export function existingAccountEmail(to: string, link: string): EmailMessage {
	const { host } = new URL(link);
	const intro = `Someone wants to create an account on ${host} with this email address, but there already is one.`;
	const outro =
		"If you forgot your password, you can choose a new one there. If this wasn't you, ignore this email.";

	return {
		to,
		subject: `Your account on ${host}`,
		text: `${intro}\n\nLog in:\n${link}\n\n${outro}`,
		html: `<p>${intro}</p><p><a href="${link}">Log in</a></p><p>${outro}</p>`
	};
}

export function invitationEmail(to: string, link: string): EmailMessage {
	const { host } = new URL(link);
	const intro = `You have been invited to manage the content of ${host}.`;
	const outro = `The link works once, for ${INVITATION_DAYS} days. If you didn't expect this, ignore this email.`;

	return {
		to,
		subject: `Your invitation to ${host}`,
		text: `${intro}\n\nCreate your account:\n${link}\n\n${outro}`,
		html: `<p>${intro}</p><p><a href="${link}">Create your account</a></p><p>${outro}</p>`
	};
}
