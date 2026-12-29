import { defineBlock, richText, text } from '#lib/index.ts';

export const article = defineBlock({
	name: 'article',
	label: 'Article',
	fields: {
		title: text(),
		body: richText({ required: true, images: true })
	}
});
