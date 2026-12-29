import * as v from 'valibot';
import type { PageStatus } from './page-settings.js';
import { listSchema } from './pagination.js';
import { pathSchema } from './page-settings.js';
import { findSlugProblem } from './slugs.js';

/** A row in the admin panel's list of collections. */
export interface CollectionSummary {
	name: string;
	label: string;
	/** How many items it has, drafts included. */
	items: number;
	/** The path of the page that shows its items, like `/posts/[slug]`, live or not. */
	path: string | null;
}

/** A row in the admin panel's list of items. */
export interface ItemSummary {
	id: string;
	slug: string;
	/** Its first text. An item without any goes by its slug. */
	title: string;
	status: PageStatus;
	/** Where visitors find it once it is live. Null while the collection has no live page. */
	path: string | null;
}

/** An item as the editor loads it. Its data is as saved, so it may be older than the config. */
export interface ItemDraft extends ItemSummary {
	collection: string;
	data: Record<string, unknown>;
}

const collection = v.pipe(v.string(), v.nonEmpty(), v.maxLength(200));

const slug = v.pipe(
	v.string('Enter a slug'),
	v.trim(),
	v.maxLength(200, 'Use at most 200 characters'),
	v.check(
		(slug) => findSlugProblem(slug) === undefined,
		({ input }) => findSlugProblem(input) ?? ''
	)
);

export const listItemsSchema = v.object({ collection, ...listSchema.entries });

export const itemIdSchema = v.object({ id: v.pipe(v.string(), v.uuid()) });

export const createItemSchema = v.object({
	collection,
	/** For the first text field. Missing if the collection has none. */
	title: v.optional(v.pipe(v.string(), v.trim()), ''),
	slug
});

export const moveItemSchema = v.object({ ...itemIdSchema.entries, slug });

/** What the editor sends. The data can have mistakes until the item is published. */
export const saveItemSchema = v.object({
	...itemIdSchema.entries,
	/** As JSON: the fields depend on the config, so they can't be form fields. */
	data: v.pipe(v.string(), v.parseJson(), v.record(v.string(), v.unknown()))
});

/** `from` is the path the item had before its slug changed. */
export const redirectMovedItemSchema = v.object({ ...itemIdSchema.entries, from: pathSchema });
