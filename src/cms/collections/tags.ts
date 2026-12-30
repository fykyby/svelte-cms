import { defineCollection, text } from '#lib/index.ts';

export const tags = defineCollection({
	name: 'tags',
	label: 'Tags',
	itemLabel: 'Tag',
	fields: { name: text({ required: true }) }
});
