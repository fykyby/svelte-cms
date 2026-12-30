import { defineCollection, text } from '#lib/index.ts';

export const sections = defineCollection({
	name: 'sections',
	label: 'Sections',
	itemLabel: 'Section',
	fields: { name: text({ required: true }) }
});
