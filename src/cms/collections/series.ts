import { defineCollection, relation, text } from '#lib/index.ts';
import { posts } from './posts.ts';

/** Posts to read one after another. Each is in one series at most. */
export const series = defineCollection({
	name: 'series',
	label: 'Series',
	itemLabel: 'Series',
	fields: {
		name: text({ required: true }),
		posts: relation(posts, { many: true, unique: true })
	}
});
