import { defineCollection, relation, text } from '#lib/index.ts';
import { sections } from './sections.ts';

export const topics = defineCollection({
	name: 'topics',
	label: 'Topics',
	itemLabel: 'Topic',
	fields: {
		name: text({ required: true }),
		section: relation(sections, { required: true })
	}
});
