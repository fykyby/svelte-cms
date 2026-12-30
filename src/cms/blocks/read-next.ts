import { defineBlock, text } from '#lib/index.ts';
import { posts } from '../collections/posts.ts';
import { section } from '../section.ts';

/** The posts that an editor chose to go with the one that the page shows. */
export const readNext = defineBlock({
	name: 'readNext',
	label: 'Read next',
	item: posts,
	fields: { title: text() },
	settings: section
});
