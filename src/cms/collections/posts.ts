import {
	bool,
	date,
	defineCollection,
	image,
	relation,
	richText,
	text,
	textarea
} from '#lib/index.ts';
import { categories } from './categories.ts';
import { tags } from './tags.ts';

export const posts = defineCollection({
	name: 'posts',
	label: 'Posts',
	itemLabel: 'Post',
	fields: {
		title: text({ required: true }),
		excerpt: textarea(),
		category: relation(categories),
		tags: relation(tags, { many: true }),
		next: relation('self', { label: 'Read next', many: true }),
		featured: bool(),
		date: date({ required: true }),
		cover: image(),
		body: richText({ required: true, images: true }),
		hidden: bool({ label: 'Hide from search engines' })
	},
	columns: ['category', 'tags', 'date'],
	page: ({ title, excerpt, hidden }) => ({ title, description: excerpt, index: !hidden })
});
