import type { EmailSender } from './sender.js';

/**
 * Prints emails in the console instead of sending them. Only for development: anyone who can read
 * the logs could use the links to reset a password.
 */
export function logEmails(): EmailSender {
	return {
		send({ to, replyTo, subject, text }) {
			const answers = replyTo ? `\nReply to ${replyTo}` : '';
			console.log(`\nEmail to ${to}${answers}\nSubject: ${subject}\n\n${text}\n`);
			return Promise.resolve();
		}
	};
}
