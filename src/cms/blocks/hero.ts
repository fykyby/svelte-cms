import { array, defineBlock, image, link, select, text, textarea } from '#lib/index.ts';
import { section } from '../section.ts';

export const hero = defineBlock({
	name: 'hero',
	label: 'Hero',
	fields: {
		eyebrow: text(),
		title: text({ required: true }),
		description: textarea(),
		image: image(),
		buttons: array({
			label: text({ required: true }),
			href: link({ label: 'Link', required: true })
		})
	},
	settings: { layout: select(['centered', 'split']), ...section }
});
