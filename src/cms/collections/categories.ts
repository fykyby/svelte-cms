import { defineCollection, text, textarea } from '#lib/index.ts';

export const categories = defineCollection({
	name: 'categories',
	label: 'Categories',
	itemLabel: 'Category',
	fields: {
		name: text({ required: true }),
		description: textarea()
	},
	page: ({ name, description }) => ({ title: name, description })
});
