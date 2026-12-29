import { defineBlock, image, richText, select, text } from '#lib/index.ts';
import { textSection } from '../section.ts';

export const article = defineBlock({
	name: 'article',
	label: 'Article',
	fields: {
		title: text(),
		body: richText({ required: true, images: true }),
		image: image()
	},
	settings: {
		layout: select(['column', 'split', 'twoColumns']),
		imageSide: select(['right', 'left'], { label: 'Image in split' }),
		...textSection
	}
});
