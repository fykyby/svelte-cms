import { array, defineBlock, file, image, link, select, text, textarea } from '#lib/index.ts';
import { section } from '../section.ts';

export const cta = defineBlock({
	name: 'cta',
	label: 'Call to action',
	fields: {
		title: text({ required: true }),
		description: textarea(),
		buttons: array({
			label: text({ required: true }),
			href: link({ label: 'Link', required: true })
		}),
		download: file(),
		image: image({ label: 'Image for the split layout' })
	},
	settings: {
		layout: select(['centered', 'split']),
		style: select(['card', 'plain']),
		...section
	}
});
