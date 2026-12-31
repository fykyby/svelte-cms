import { defineBlock, select, text, textarea } from '#lib/index.ts';
import { textSection } from '../section.ts';

/**
 * One block for all forms of an account, as each has a page of its own but they look the same. The links
 * in emails lead back to these pages, which then show the next step.
 */
export const account = defineBlock({
	name: 'account',
	label: 'Account form',
	fields: {
		form: select(['log in', 'sign up', 'reset password', 'your account']),
		title: text({ required: true }),
		description: textarea()
	},
	settings: textSection
});
