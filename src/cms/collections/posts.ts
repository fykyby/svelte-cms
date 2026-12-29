import {
	bool,
	date,
	defineCollection,
	image,
	richText,
	select,
	text,
	textarea
} from '#lib/index.ts';

export const posts = defineCollection({
	name: 'posts',
	label: 'Posts',
	itemLabel: 'Post',
	fields: {
		title: text({ required: true }),
		excerpt: textarea(),
		category: select(['guides', 'news']),
		featured: bool(),
		date: date({ required: true }),
		cover: image(),
		body: richText({ required: true, images: true })
	},
	page: ({ title, excerpt }) => ({ title, description: excerpt })
});
