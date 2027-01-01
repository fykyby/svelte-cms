import { invalid } from '@sveltejs/kit';
import { form } from '$app/server';
import { CONTACT_EMAIL } from '$app/env/private';
import { cms, ContentError } from '#lib/server/index.ts';
import { messages } from '../collections/messages.ts';
import { contactSchema } from './contact-schema.ts';

/** Saves a message, and sends it to whoever answers them. */
export const sendMessage = form(
	contactSchema,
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
