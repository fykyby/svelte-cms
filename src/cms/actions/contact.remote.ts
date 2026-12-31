import * as v from 'valibot';
import { form } from '$app/server';
import { CONTACT_EMAIL } from '$app/env/private';
import { cms } from '#lib/server/index.ts';
import { messages } from '../collections/messages.ts';

const line = (missing: string) =>
	v.pipe(v.string(missing), v.trim(), v.nonEmpty(missing), v.maxLength(200, 'This is too long'));

/** Saves a message, and sends it to whoever answers them. */
export const sendMessage = form(
	v.object({
		name: line('Enter your name'),
		email: v.pipe(line('Enter your email address'), v.email('Enter a valid email address')),
		message: v.pipe(
			v.string('Enter a message'),
			v.trim(),
			v.nonEmpty('Enter a message'),
			v.maxLength(5000, 'Use at most 5000 characters')
		)
	}),
	async ({ name, email, message }) => {
		await cms.limit('contact', { max: 5, minutes: 10 });
		await cms.items(messages).create({ name, email, message });

		// Never let the browser say who gets it, or the form could send emails to anyone.
		if (CONTACT_EMAIL) {
			try {
				await cms.sendEmail({
					to: CONTACT_EMAIL,
					replyTo: email,
					subject: `Message from ${name}`,
					text: message
				});
			} catch (error) {
				// It is saved, so nothing is lost.
				console.error('The message could not be sent by email', error);
			}
		}
		return { sent: true };
	}
);
