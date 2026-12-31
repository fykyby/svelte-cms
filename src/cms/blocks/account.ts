import { defineBlock, select, text, textarea } from '#lib/index.ts';
import { textSection } from '../section.ts';

/** One block for all forms of an account, as each has a page of its own but they look the same. */
export const account = defineBlock({
	name: 'account',
	label: 'Account form',
	fields: {
		form: select([
			'log in',
			'sign up',
			'create account',
			'forgot password',
			'new password',
			'confirm email',
			'settings'
		]),
		title: text({ required: true }),
		description: textarea()
	},
	settings: textSection
});
