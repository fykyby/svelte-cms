import { array, defineBlock, file, link, select, text, textarea } from '#lib/index.ts';

export const cta = defineBlock({
	name: 'cta',
	label: 'Call to action',
	fields: {
		title: text({ required: true }),
		description: textarea(),
		style: select(['card', 'plain']),
		buttons: array({
			label: text({ required: true }),
			href: link({ label: 'Link', required: true })
		}),
		download: file()
	}
});
