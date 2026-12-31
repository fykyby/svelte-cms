import { defineCollection, file, select, text, textarea } from '#lib/index.ts';

/** What visitors send with the contact form. Private, so no page can show them. */
export const messages = defineCollection({
	name: 'messages',
	label: 'Messages',
	itemLabel: 'Message',
	private: true,
	fields: {
		name: text({ required: true }),
		email: text({ required: true }),
		message: textarea({ required: true }),
		attachment: file(),
		status: select(['new', 'answered'])
	},
	columns: ['email', 'status']
});
