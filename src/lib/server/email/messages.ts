import { m } from '../../paraglide/messages.js';
import { DEFAULT_LANGUAGE, type Language } from '../../core/language.js';
import { INVITATION_DAYS } from '../../core/users.js';
import type { EmailMessage } from './sender.js';

// Those to editors are in the language of the admin panel. Visitors always get the English ones, which
// the app can replace.

/** Goes to the new address, which proves that the user can read its emails. */
export function confirmEmailEmail(
	to: string,
	link: string,
	locale: Language = DEFAULT_LANGUAGE
): EmailMessage {
	const { host } = new URL(link);
	const intro = m.email_change_intro({ host }, { locale });
	const outro = m.email_change_outro({}, { locale });

	return {
		to,
		subject: m.email_change_subject({}, { locale }),
		text: `${intro}\n\n${m.email_change_ask({}, { locale })}\n${link}\n\n${outro}`,
		html: `<p>${intro}</p><p><a href="${link}">${m.email_change_link({}, { locale })}</a></p><p>${outro}</p>`
	};
}

export function passwordResetEmail(
	to: string,
	link: string,
	locale: Language = DEFAULT_LANGUAGE
): EmailMessage {
	const { host } = new URL(link);
	const intro = m.email_reset_intro({ host }, { locale });
	const outro = m.email_reset_outro({}, { locale });

	return {
		to,
		subject: m.email_reset_subject({}, { locale }),
		text: `${intro}\n\n${m.email_reset_ask({}, { locale })}\n${link}\n\n${outro}`,
		html: `<p>${intro}</p><p><a href="${link}">${m.email_reset_link({}, { locale })}</a></p><p>${outro}</p>`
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

export function invitationEmail(
	to: string,
	link: string,
	locale: Language = DEFAULT_LANGUAGE
): EmailMessage {
	const { host } = new URL(link);
	const intro = m.email_invitation_intro({ host }, { locale });
	const outro = m.email_invitation_outro({ days: INVITATION_DAYS }, { locale });

	return {
		to,
		subject: m.email_invitation_subject({ host }, { locale }),
		text: `${intro}\n\n${m.email_invitation_ask({}, { locale })}\n${link}\n\n${outro}`,
		html: `<p>${intro}</p><p><a href="${link}">${m.email_invitation_link({}, { locale })}</a></p><p>${outro}</p>`
	};
}
