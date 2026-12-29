import type { EmailSender } from './sender.js';

/**
 * Prints emails in the console instead of sending them. Only for development: anyone who can read
 * the logs could use the links to reset a password.
 */
export function logEmails(): EmailSender {
	return {
		send({ to, subject, text }) {
			console.log(`\nEmail to ${to}\nSubject: ${subject}\n\n${text}\n`);
			return Promise.resolve();
		}
	};
}
