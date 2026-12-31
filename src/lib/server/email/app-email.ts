import * as v from 'valibot';
import type { EmailMessage, EmailSender } from './sender.js';

/** An email that the app's own code sends. */
export interface AppEmail {
	/** One address, like `ada@example.com`. */
	to: string;
	subject: string;
	/** For apps that don't show HTML, and without `html` for all of them. */
	text: string;
	/** What visitors typed has to be escaped in here. */
	html?: string;
	/** Who gets the answer, such as the visitor who filled in a form. */
	replyTo?: string;
}

/** Only an address by itself: with `a@example.com, b@example.com`, visitors could add recipients. */
const address = v.pipe(v.string(), v.email());

/** Checks an email, and makes its HTML from the text if there is none. */
export function prepareEmail({ to, subject, text, html, replyTo }: AppEmail): EmailMessage {
	for (const [name, value] of Object.entries({ to, replyTo })) {
		if (value !== undefined && !v.is(address, value)) {
			throw new Error(`cms.sendEmail: \`${name}\` has to be one email address`);
		}
	}
	return {
		to,
		// A line break would start another header.
		subject: subject.replace(/\s+/g, ' ').trim(),
		text,
		html: html ?? toHtml(text),
		...(replyTo === undefined ? {} : { replyTo })
	};
}

/** Throws if the email couldn't be sent, or the app has no `email`. */
export async function sendAppEmail(
	sender: EmailSender | undefined,
	email: AppEmail
): Promise<void> {
	if (!sender) throw new Error('cms.sendEmail: pass `email` to `createCms` first');
	await sender.send(prepareEmail(email));
}

const ENTITIES: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;'
};

const escape = (text: string) =>
	text.replace(/[&<>"']/g, (character) => ENTITIES[character] ?? character);

/** Empty lines start a new paragraph. */
const toHtml = (text: string) =>
	text
		.trim()
		.split(/(?:\r?\n){2,}/)
		.map((paragraph) => `<p>${escape(paragraph).replace(/\r?\n/g, '<br>')}</p>`)
		.join('');
