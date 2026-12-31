import { invalid } from '@sveltejs/kit';
import * as v from 'valibot';
import { form } from '$app/server';
import { CONTACT_EMAIL } from '$app/env/private';
import { cms, ContentError } from '#lib/server/index.ts';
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
		),
		attachment: v.optional(v.file())
	}),
	async ({ name, email, message, attachment }, issue) => {
		await cms.limit('contact', { max: 5, minutes: 10 });

		// Known if they are logged in. They can download their own file then, like editors.
		const owner = (await cms.auth.getUser())?.id;
		let file: string | undefined;
		try {
			// Without a file, browsers send an empty one.
			if (attachment?.size) {
				file = await cms.files.upload(attachment, {
					accept: ['pdf', 'jpg', 'jpeg', 'png'],
					maxSize: 5 * 1024 * 1024,
					owner
				});
			}
		} catch (error) {
			if (error instanceof ContentError) invalid(issue.attachment(error.message));
			throw error;
		}
		await cms.items(messages).create({ name, email, message, attachment: file }, { owner });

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
