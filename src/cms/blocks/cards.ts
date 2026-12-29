import { array, defineBlock, image, link, select, text, textarea } from '#lib/index.ts';
import { section } from '../section.ts';

export const cards = defineBlock({
	name: 'cards',
	label: 'Cards',
	fields: {
		title: text(),
		cards: array(
			{
				title: text({ required: true }),
				description: textarea(),
				category: text(),
				date: text(),
				image: image(),
				href: link({ label: 'Link' }),
				linkText: text()
			},
			{ paginate: true }
		)
	},
	settings: {
		layout: select(['grid', 'list', 'cover']),
		style: select(['plain', 'card']),
		...section
	}
});
