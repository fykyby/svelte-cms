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
	// The admin panel shows them in the language of the editor. Without translations, a text is enough.
	label: { en: 'Posts', pl: 'Wpisy' },
	itemLabel: { en: 'Post', pl: 'Wpis' },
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
	columns: ['category', 'tags', 'date', 'createdAt', 'updatedAt'],
	page: ({ title, excerpt, hidden, cover }) => ({
		title,
		description: excerpt,
		index: !hidden,
		image: cover
	}),
	structuredData: ({ title, excerpt, cover, date }, { url, toUrl, owner }) => ({
		'@type': 'BlogPosting',
		headline: title,
		description: excerpt || undefined,
		image: cover && toUrl(cover.src),
		datePublished: date,
		mainEntityOfPage: url,
		author: owner,
		publisher: owner
	})
});
