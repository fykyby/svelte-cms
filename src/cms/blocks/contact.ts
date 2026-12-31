import { defineBlock, text, textarea } from '#lib/index.ts';
import { textSection } from '../section.ts';

export const contact = defineBlock({
	name: 'contact',
	label: 'Contact form',
	fields: {
		title: text({ required: true }),
		description: textarea(),
		thanks: text({ label: 'Text after sending', required: true })
	},
	settings: textSection
});
