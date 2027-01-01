import * as v from 'valibot';
import type { CollectionDefinition } from './definitions.js';
import type { ItemFilter } from './filters.js';
import type { LinkPaths } from './links.js';
import type { VisitorControls } from './visitors.js';
import {
	showFields,
	type Field,
	type Fields,
	type FieldValues,
	type ItemsField,
	type MediaFiles
} from './fields.js';

/** What the CMS adds to the fields of an item. Collections can't have fields with these names. */
export interface ItemInfo {
	id: string;
	slug: string;
	/** Where visitors can open it. Undefined while its collection has no live page. */
	url: string | undefined;
	/** When it first went live. */
	publishedAt: Date;
	/** When it was added, which can be long before it went live. */
	createdAt: Date;
	/**
	 * When what visitors see last changed. Saving a draft doesn't change it. For a draft, and for an item
	 * of a private collection, it is when that was last changed.
	 */
	updatedAt: Date;
}

/** What items can be sorted by besides their fields. */
export type ItemDate = 'createdAt' | 'updatedAt';

/** The fields without the relations to the same collection. */
type OtherFields<F extends Fields> = {
	[Key in keyof F as F[Key] extends { self: true } ? never : Key]: F[Key];
};

/** An item that another one of its collection points to. */
type SelfItem<F extends Fields> = FieldValues<OtherFields<F>> & ItemInfo;

/** An item as components get it. */
export type ItemValues<F extends Fields> = {
	[Key in keyof F]: F[Key] extends { self: true; kind: 'relations' }
		? SelfItem<F>[]
		: F[Key] extends { self: true }
			? SelfItem<F> | undefined
			: ReturnType<F[Key]['show']>;
} & ItemInfo;

/** A live item as it is saved. */
export interface LiveItem extends ItemInfo {
	data: Record<string, unknown>;
}

/** Which items of a collection to load for a list. */
export interface ItemsQuery {
	collection: CollectionDefinition;
	/** The fields of the items that are needed. */
	fields: Fields;
	perPage: number;
	/** Whether the other items are on more pages. */
	paginated: boolean;
	/** The key of the field to sort by, or an `ItemDate`. Without it, that is `createdAt`. */
	orderBy?: string;
	order: 'asc' | 'desc';
	/** Items have to pass all of them. */
	filters?: ItemFilter[];
	/** One of the fields with these keys has to contain the text. */
	search?: { text: string; keys: string[] };
	/** The id of an item to leave out. */
	exclude?: string;
	/** The id of the user whose items these are. */
	owner?: string;
}

/** What components get for an `items` field, and for an `array` with `paginate`. */
export interface ItemList<Item = unknown> {
	items: Item[];
	/** How many there are on all pages together. */
	total: number;
	perPage: number;
	/** The page that is shown, from `?page=2` in the address. */
	page: number;
	pageCount: number;
	/** What visitors can choose, if an editor turned that on. */
	controls?: VisitorControls;
}

/** Stands for a list on a page: its `items` field, or the `listKey` of a connected one. */
export type ListId = ItemsField | string;

/** The items for each list on a page. */
export type ItemLists = ReadonlyMap<ListId, ItemList<LiveItem>>;

/** A live item that a relation points to. */
export interface RelatedItem extends LiveItem {
	/** The name of its collection. */
	collection: string;
}

/** What was loaded besides files, for the fields that show it. */
export interface LoadedItems {
	lists?: ItemLists;
	/** By their id. */
	related?: ReadonlyMap<string, RelatedItem>;
	links?: LinkPaths;
}

const RESERVED: (keyof ItemInfo)[] = ['id', 'slug', 'url', 'publishedAt', 'createdAt', 'updatedAt'];
const DEFAULT_PER_PAGE = 12;

interface ItemsOptions<F extends Fields, Key extends keyof F> {
	label?: string;
	/** The fields that the component needs. Others aren't sent to the browser. Defaults to all. */
	pick?: readonly Key[];
	/** How many are on one page. The rest is at `?page=2` and so on. Defaults to 12. */
	perPage?: number;
	/** Shows only this many, without other pages. */
	limit?: number;
	/** The field to sort by, or one of the dates that every item has. Defaults to `createdAt`. */
	orderBy?: (keyof F & string) | ItemDate;
	/** Defaults to `desc`: the newest, latest or highest first. */
	order?: 'asc' | 'desc';
}

/**
 * The live items of a collection. Editors have nothing to fill in. Lists on the same page that have
 * a `perPage` share the page number in the address.
 */
export function items<F extends Fields, Key extends keyof F & string = keyof F & string>(
	collection: CollectionDefinition<F>,
	{ label, pick, perPage = DEFAULT_PER_PAGE, limit, orderBy, order = 'desc' }: ItemsOptions<F, Key>
): ItemsField<ItemValues<Pick<F, Key>>> {
	const keys: readonly string[] = pick ?? Object.keys(collection.fields);
	const fields = Object.fromEntries(
		Object.entries(collection.fields).filter(([key]) => keys.includes(key))
	);

	const field: ItemsField<ItemValues<Pick<F, Key>>> = {
		kind: 'items',
		label,
		collection,
		fields,
		perPage: limit ?? perPage,
		paginated: limit === undefined,
		orderBy,
		order,
		schema: v.optional(v.null(), null),
		read: () => null,
		show: (_, files, loaded) => {
			const list = loaded?.lists?.get(field) ?? emptyList(field.perPage);
			return {
				...list,
				// Picking the fields in a loop loses the type of each key.
				items: list.items.map((item) => showItem(fields, item, files, loaded)) as ItemValues<
					Pick<F, Key>
				>[]
			};
		}
	};
	return field;
}

/** An item's fields and what the CMS adds to them, as components get them. */
export function showItem(
	fields: Fields,
	{ data, id, slug, url, publishedAt, createdAt, updatedAt }: LiveItem,
	files: MediaFiles,
	loaded?: LoadedItems
): Record<string, unknown> {
	const info: ItemInfo = { id, slug, url, publishedAt, createdAt, updatedAt };
	return { ...showFields(fields, data, files, loaded), ...info };
}

function emptyList(perPage: number): ItemList<LiveItem> {
	return { items: [], total: 0, perPage, page: 1, pageCount: 1 };
}

/** The `items` fields in a set of fields, lists included. */
export function findItemsFields(fields: Fields): ItemsField[] {
	return Object.values(fields).flatMap((field: Field) => {
		if (field.kind === 'items') return [field];
		return field.kind === 'array' ? findItemsFields(field.fields) : [];
	});
}

export function assertItemFields(collection: string, fields: Fields): void {
	const reserved = RESERVED.find((name) => Object.hasOwn(fields, name));
	if (reserved) {
		throw new Error(
			`Collection "${collection}": rename the field "${reserved}". The CMS adds one with this name`
		);
	}
	if (findItemsFields(fields).length) {
		throw new Error(`Collection "${collection}": items can't have an \`items\` field`);
	}
}

/** The field that names an item: the first one with a single line of text. */
export function findTitleField(fields: Fields): string | undefined {
	return Object.keys(fields).find((key) => fields[key]?.kind === 'text');
}
