import { defineCollection, relation, richText, text } from '#lib/index.ts';
import { topics } from './topics.ts';

/** Shown at `/lessons/[topic.section]/[topic]/[slug]`. The relations have to be required for that. */
export const lessons = defineCollection({
	name: 'lessons',
	label: 'Lessons',
	itemLabel: 'Lesson',
	fields: {
		title: text({ required: true }),
		topic: relation(topics, { required: true }),
		body: richText({ required: true })
	},
	page: ({ title }) => ({ title })
});
