import { array, defineBlock, image, link, select, text, textarea } from '#lib/index.ts';

export const hero = defineBlock({
	name: 'hero',
	label: 'Hero',
	fields: {
		eyebrow: text(),
		title: text({ required: true }),
		description: textarea(),
		image: image(),
		spacing: select(['default', 'compact']),
		buttons: array({
			label: text({ required: true }),
			href: link({ label: 'Link', required: true })
		})
	}
});
