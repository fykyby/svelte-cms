import type { Snippet } from 'svelte';
import { type Label } from './labels.js';
import type { Breadcrumb } from './breadcrumbs.js';
import type { Fields, FieldValues } from './fields.js';
import { assertItemFields, type ItemDate, type ItemValues } from './items.js';
import { connectSelf } from './relations.js';
import type { CmsImage } from './media.js';
import { getLatestVersion, type BlockMigration, type Migrations } from './migrations.js';
import { assertSettings } from './settings.js';
import type { SlugSource } from './slugs.js';
import type { StructuredData, StructuredDataContext } from './structured-data.js';

interface DefinitionOptions<F extends Fields> {
	/** Saved with the content, so changing it disconnects content that already exists. */
	name: string;
	/** Shown in the admin panel. Can be in each of its languages: `{ en: 'Posts', pl: 'Wpisy' }`. */
	label: Label;
	fields: F;
	/**
	 * Changes saved content when the fields change, by the version that each leads to, starting with
	 * `2`. Without them, new fields start with their defaults, and the values of removed ones are
	 * ignored, and gone once the content is saved again. So add one together with the change.
	 */
	migrations?: Migrations;
}

/** What browsers and search engines get for the page of an item. */
export interface ItemPage {
	title: string;
	description?: string;
	/**
	 * `false` keeps search engines from listing it. It can't undo it for a page or site that is hidden
	 * from them.
	 */
	index?: boolean;
	/** What shared links show, from an `image()` field. Without it, that is the image of the page. */
	image?: CmsImage;
}

interface CollectionOptions<F extends Fields> extends DefinitionOptions<F> {
	/** What one item is called in the admin panel, such as `Post`. Defaults to `Item`. */
	itemLabel?: Label;
	/**
	 * Only for the admin panel and the app's own code, such as the messages of a contact form. No page
	 * can show the items, and they have no drafts: what is saved counts at once. Defaults to `false`.
	 */
	private?: boolean;
	/**
	 * Editors can only look at the items and delete them, such as what visitors sent. The app's own code
	 * can still add and change them. Only for private collections. Defaults to `false`.
	 */
	readOnly?: boolean;
	/**
	 * What fills in the last part of a new item's address. `title` makes `my-first-post` out of its
	 * title, and `id` makes a random ID like `k7m2xq9d`. Editors can change it. Defaults to `title`.
	 */
	slug?: SlugSource;
	/**
	 * What browsers and search engines get for an item's page. Without it, the title is the item's
	 * first text.
	 */
	page?(item: ItemValues<F>): ItemPage;
	/**
	 * What search engines get to understand an item on its own page, such as an `Article` with its
	 * author. The page only has it, visitors don't see it.
	 */
	structuredData?(item: ItemValues<F>, context: StructuredDataContext): StructuredData | undefined;
}

export interface CollectionDefinition<F extends Fields = Fields> extends CollectionOptions<F> {
	/** The one that its last migration leads to. */
	version: number;
	private: boolean;
	readOnly: boolean;
	slug: SlugSource;
	columns?: readonly string[];
	type: 'collection';
}

interface ColumnOptions<F extends Fields> {
	/**
	 * The columns of the list in the admin panel, next to the title and the status. Editors can choose
	 * others. Defaults to the slug, the relations and both dates.
	 */
	columns?: readonly ((keyof F & string) | 'slug' | ItemDate)[];
}

type ItemSource = CollectionDefinition | undefined;

/** The fields of a block without settings. */
type NoFields = Record<never, never>;

interface BlockOptions<
	F extends Fields,
	C extends ItemSource,
	S extends Fields
> extends DefinitionOptions<F> {
	/**
	 * Gives the component an `item` of this collection. The block can then only be added to the page
	 * that shows the collection's items, and it can't be shared.
	 */
	item?: C;
	/**
	 * How the block looks in its place on a page, such as the space around it. Edited in a dialog,
	 * apart from the content, and also for shared blocks on each page. The component gets them as
	 * `settings`.
	 */
	settings?: S;
	migrations?: Migrations<BlockMigration>;
	/**
	 * What search engines get to understand the block, such as an `FAQPage` with its questions. It
	 * should only say what visitors can see too.
	 */
	structuredData?(
		content: FieldValues<F>,
		context: StructuredDataContext
	): StructuredData | undefined;
}

export interface BlockDefinition<
	F extends Fields = Fields,
	C extends ItemSource = ItemSource,
	S extends Fields = Fields
> extends BlockOptions<F, C, S> {
	/** The one that its last migration leads to. */
	version: number;
	settings: S;
	type: 'block';
}

interface LayoutOptions<F extends Fields> extends DefinitionOptions<F> {
	/**
	 * The title for browsers and search engines, such as the page's title followed by the site's name.
	 * Without it, the page's title is used as it is.
	 */
	title?(pageTitle: string, content: FieldValues<F>): string;
}

export interface LayoutDefinition<F extends Fields = Fields> extends LayoutOptions<F> {
	/** The one that its last migration leads to. */
	version: number;
	type: 'layout';
}

/** Describes a page section. Pair it with a component using `block` in the config. */
export function defineBlock<
	F extends Fields,
	C extends ItemSource = undefined,
	S extends Fields = NoFields
>(options: BlockOptions<F, C, S>): BlockDefinition<F, C, S> {
	if (options.item && Object.hasOwn(options.fields, 'item')) {
		throw new Error(`Block "${options.name}": its item takes the place of the field "item"`);
	}
	// Without settings, there is nothing in S.
	const settings = options.settings ?? ({} as S);
	assertSettings(options.name, options.fields, settings);
	const version = getLatestVersion(options.name, options.migrations);
	return { ...options, version, settings, type: 'block' };
}

/** Describes items that all have the same fields, such as posts. List it in the config. */
export function defineCollection<F extends Fields>(
	options: CollectionOptions<F> & ColumnOptions<F>
): CollectionDefinition<F> {
	assertItemFields(options.name, options.fields);
	if (options.readOnly && !options.private) {
		// Nobody could publish its items.
		throw new Error(`Collection "${options.name}": only a private one can be \`readOnly\``);
	}
	const collection: CollectionDefinition<F> = {
		private: false,
		readOnly: false,
		// Nobody sees the slug of a private item.
		slug: options.private ? 'id' : 'title',
		...options,
		version: getLatestVersion(options.name, options.migrations),
		type: 'collection'
	};
	collection.fields = connectSelf(options.fields, collection);
	return collection;
}

/** Describes what surrounds a page's blocks. Pair it with a component using `layout`. */
export function defineLayout<F extends Fields>(options: LayoutOptions<F>): LayoutDefinition<F> {
	for (const name of ['children', 'breadcrumbs']) {
		if (Object.hasOwn(options.fields, name)) {
			throw new Error(`Layout "${options.name}": the CMS uses the name "${name}", so no field can`);
		}
	}
	const version = getLatestVersion(options.name, options.migrations);
	return { ...options, version, type: 'layout' };
}

/** In a tuple, as a block without a collection has `never` here. */
type ItemProp<C> = [C] extends [never]
	? unknown
	: C extends CollectionDefinition<infer F>
		? { item: ItemValues<F> }
		: unknown;

/** Props of a block's component: `BlockProps<typeof hero>`. */
export type BlockProps<D extends BlockDefinition> = FieldValues<D['fields']> &
	ItemProp<NonNullable<D['item']>> &
	([keyof D['settings']] extends [never] ? unknown : { settings: FieldValues<D['settings']> });

/** An item of a collection, as components get it: `CollectionItem<typeof posts>`. */
export type CollectionItem<D extends CollectionDefinition> = ItemValues<D['fields']>;

/** Props of a layout's component. `children` is the page's blocks. */
export type LayoutProps<D extends LayoutDefinition> = FieldValues<D['fields']> & {
	children: Snippet;
	/**
	 * The way from the home page to this one, which is the last. Empty on the home page. The CMS tells
	 * search engines the same.
	 */
	breadcrumbs: Breadcrumb[];
};
