import * as v from 'valibot';
import { m } from '../paraglide/messages.js';
import type { PageStatus } from './page-settings.js';
import { itemListSchema, ITEM_ORDERS, type ItemOrder, type RelatedTitle } from './item-lists.js';
import { pathSchema } from './page-settings.js';
import type { PreviewTarget } from './preview.js';
import { publishEntries, revisionSchema } from './revisions.js';
import { findSlugProblem } from './slugs.js';

/** A row in the admin panel's list of collections. */
export interface CollectionSummary {
	name: string;
	label: string;
	/** How many items it has, drafts included. */
	items: number;
	/** Whether visitors can never see them. */
	isPrivate: boolean;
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
	/**
	 * Where visitors find it once it is live. Null while the collection has no live page, or an item
	 * that is part of the address isn't live.
	 */
	path: string | null;
	/** Whether the collection has a live page. */
	hasPage: boolean;
	createdAt: Date;
	/** When anything about it was last saved, unlike what visitors get. */
	updatedAt: Date;
}

/** An item in a list, with what was asked for besides. */
export interface ItemRow extends ItemSummary {
	/** What its columns show. For relations, the items they point to, as `RelatedTitle[]`. */
	values: Record<string, unknown>;
	/** The other item that already points to it, if only one can. */
	takenBy?: RelatedTitle;
	/** Whether it is one of those that were asked for `first`. */
	isFirst: boolean;
}

/** An item as the editor loads it. Its data is as saved, so it may be older than the config. */
export interface ItemDraft extends ItemSummary {
	collection: string;
	/** When what visitors see last changed. Null if it isn't live. */
	liveUpdatedAt: Date | null;
	/** The user it belongs to, if the app's code gave it one. */
	owner: { name: string; email: string } | null;
	data: Record<string, unknown>;
	/** Of the content above. */
	revision: number;
	preview: PreviewTarget;
}

const collection = v.pipe(v.string(), v.nonEmpty(), v.maxLength(200));

const slug = v.pipe(
	v.string(m.enter_the_last_part_of_the_address),
	v.trim(),
	v.maxLength(200, m.use_at_most_200_characters),
	v.check(
		(slug) => findSlugProblem(slug) === undefined,
		({ input }) => findSlugProblem(input) ?? ''
	)
);

export const itemIdSchema = v.object({ id: v.pipe(v.string(), v.uuid()) });

const ids = v.pipe(v.array(itemIdSchema.entries.id), v.maxLength(1000, m.change_fewer_at_once));

const relationPath = v.pipe(v.string(), v.maxLength(200));

export const listItemsSchema = v.object({
	collection,
	...itemListSchema.entries,
	/** The fields to send, for the columns. */
	columns: v.optional(v.pipe(v.array(v.string()), v.maxLength(50)), []),
	/** Says which items are taken, for a relation of another collection that can only have each once. */
	takenFor: v.optional(v.object({ collection, path: relationPath })),
	/** The id of an item to leave out, as none can point to itself. */
	exclude: v.optional(itemIdSchema.entries.id),
	order: v.optional(v.picklist(Object.keys(ITEM_ORDERS) as ItemOrder[]), 'newest'),
	/** Puts some items before the others: these, or those whose relation points to an item. */
	first: v.optional(
		v.union([v.object({ ids }), v.object({ path: relationPath, id: itemIdSchema.entries.id })])
	)
});

export type ListItemsQuery = Omit<v.InferOutput<typeof listItemsSchema>, 'collection'>;

/** Which items point to the one with the `id`. */
export const relateItemsSchema = v.object({
	...itemIdSchema.entries,
	/** The collection that has the relation. */
	collection,
	/** Which one it is, like `category`. */
	path: relationPath,
	/** As JSON, as the ids are many. */
	changes: v.pipe(
		v.string(),
		v.parseJson(),
		v.object({
			add: ids,
			remove: ids,
			/** Also changes what is live, instead of only the drafts. */
			live: v.boolean()
		})
	)
});

export type RelateItemsInput = v.InferOutput<typeof relateItemsSchema>;

export const createItemSchema = v.object({
	collection,
	/** For the first text field. Missing if the collection has none. */
	title: v.optional(v.pipe(v.string(), v.trim()), ''),
	slug
});

/** The `id` is that of the item to copy. The rest is for the new one. */
export const duplicateItemSchema = v.object({
	...itemIdSchema.entries,
	title: createItemSchema.entries.title,
	slug
});

export const moveItemSchema = v.object({ ...itemIdSchema.entries, slug });

/** What the editor sends. The data can have mistakes until the item is published. */
export const saveItemSchema = v.object({
	...itemIdSchema.entries,
	/** The one that the data is based on. */
	revision: revisionSchema,
	/** As JSON: the fields depend on the config, so they can't be form fields. */
	data: v.pipe(v.string(), v.parseJson(), v.record(v.string(), v.unknown()))
});

export const publishItemSchema = v.object({ ...itemIdSchema.entries, ...publishEntries });

export const discardItemDraftSchema = publishItemSchema;

/** `from` is the path the item had before its slug changed. */
export const redirectMovedItemSchema = v.object({ ...itemIdSchema.entries, from: pathSchema });
