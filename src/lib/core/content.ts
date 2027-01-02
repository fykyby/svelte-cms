import * as v from 'valibot';
import { m } from '../paraglide/messages.js';
import { getItemLabel, getLabel } from './labels.js';
import {
	fillConnections,
	findConnectedLists,
	findConnectionIssues,
	findInConnections,
	findOptionCollections,
	listKey,
	omitConnected,
	readConnections,
	type Connections
} from './connections.js';
import { findBlock, findCollection, findLayout, type CmsConfig } from './config.js';
import type {
	BlockDefinition,
	CollectionDefinition,
	ItemPage,
	LayoutDefinition
} from './definitions.js';
import {
	fieldsSchema,
	readFields,
	showFields,
	summarize,
	type Fields,
	type FindInFields,
	type MediaFiles
} from './fields.js';
import {
	findItemsFields,
	showItem,
	type ItemsQuery,
	type ListId,
	type LiveItem,
	type LoadedItems
} from './items.js';
import type { CmsImage } from './media.js';
import { migrateContent, migrateSettings } from './migrations.js';
import { readSettings } from './settings.js';
import type { Breadcrumb } from './breadcrumbs.js';
import type { ListParams, RelatedOptions } from './visitors.js';

/** A block as it is saved. `version` is the definition's version at that time. */
export interface StoredBlock {
	id: string;
	type: string;
	version: number;
	data: Record<string, unknown>;
	/** Fields that are filled from a collection instead. */
	connections?: Connections;
	/** Those that differ from the defaults. */
	settings?: Record<string, unknown>;
}

/** Stands for a shared block, whose content is saved once for all pages. */
export interface SharedReference {
	/** Belongs to the place on the page, not to the shared block. */
	id: string;
	/** The id of the shared block. */
	shared: string;
	/** The definition's version when the settings were saved. Missing if it was the first one. */
	version?: number;
	/** They belong to the place on the page, too. */
	settings?: Record<string, unknown>;
}

export type PageBlock = StoredBlock | SharedReference;

/** The live content of a shared block. Its version is the definition's version at that time. */
export type SharedContent = Omit<StoredBlock, 'id' | 'connections' | 'settings'>;

export interface StoredPage {
	title: string;
	/** For search engines. Pages saved before it was added don't have it. */
	description?: string;
	/** Whether search engines can list it. Pages saved before it was added don't have it, and can be. */
	index?: boolean;
	/** The id of the image for shared links. Empty or missing if it has none. */
	image?: string;
	/** Whether only visitors who are logged in can see it. Defaults to false. */
	loginRequired?: boolean;
	/** Whether it is made anew for each visit. Defaults to false. */
	skipCache?: boolean;
	layout: string;
	blocks: PageBlock[];
}

/** A page whose shared blocks have been replaced by their content. */
export interface CompletePage extends StoredPage {
	blocks: StoredBlock[];
}

export interface StoredLayout {
	version: number;
	data: Record<string, unknown>;
}

/** The content of an item of a collection. */
export interface StoredItem {
	version: number;
	data: Record<string, unknown>;
}

/** A page to save. New blocks have no `id` yet. */
export interface PageInput {
	title: string;
	description?: string;
	/** Whether search engines can list it. Defaults to true. */
	index?: boolean;
	/** The id of the image for shared links. */
	image?: string;
	/** Whether only visitors who are logged in can see it. Defaults to false. */
	loginRequired?: boolean;
	/** Whether it is made anew for each visit. Defaults to false. */
	skipCache?: boolean;
	layout: string;
	blocks: BlockInput[];
}

export type BlockInput =
	| {
			id?: string;
			type: string;
			data: Record<string, unknown>;
			connections?: Record<string, unknown>;
			settings?: Record<string, unknown>;
	  }
	| { id?: string; shared: string; version?: number; settings?: Record<string, unknown> };

/** The item that a page shows. */
export interface PageItem extends LiveItem {
	collection: CollectionDefinition;
}

/** What a page shows from collections. */
interface PageItems extends LoadedItems {
	item?: PageItem;
	/** What the visitor chose for the lists. */
	params?: ListParams;
	/** What visitors can choose for relations. */
	options?: RelatedOptions;
}

/** A page ready to render: every block exists in the config and has all of its fields. */
export interface PageContent {
	title: string;
	description: string;
	/** Whether search engines can list it, as far as the page and its item say. */
	index: boolean;
	/** For shared links: the item's, or the one of the page. */
	image?: CmsImage;
	/** From the home page to this one. Empty if no page is above it. */
	breadcrumbs: Breadcrumb[];
	layout: { name: string; data: Record<string, unknown> };
	blocks: { id: string; type: string; data: Record<string, unknown> }[];
}

export class ContentError extends Error {
	override name = 'ContentError';
}

export function isShared<T extends object>(block: T): block is Extract<T, { shared: string }> {
	return 'shared' in block;
}

/** The ids of the shared blocks on a page. */
export function findSharedIds(blocks: (BlockInput | PageBlock)[]): string[] {
	return [...new Set(blocks.filter(isShared).map(({ shared }) => shared))];
}

/** Puts the content of shared blocks in their places. Those that aren't live are left out. */
export function insertShared(
	page: StoredPage,
	shared: ReadonlyMap<string, SharedContent>
): CompletePage {
	const blocks = page.blocks.flatMap((block): StoredBlock[] => {
		if (!isShared(block)) return [block];
		const content = shared.get(block.shared);
		return content ? [{ ...content, id: block.id, ...pickSettings(block.settings) }] : [];
	});
	return { ...page, blocks };
}

/** Leaves them out if there are none. */
const pickSettings = (settings: Record<string, unknown> = {}) =>
	Object.keys(settings).length ? { settings } : {};

/** Leaves out the first one, which most blocks have. */
const pickVersion = (version = 1) => (version > 1 ? { version } : {});

/**
 * Notes which version the settings of shared blocks have. `types` has the names of these blocks by the
 * id of the shared one.
 */
export function stampShared(
	config: CmsConfig,
	blocks: PageBlock[],
	types: ReadonlyMap<string, string>
): PageBlock[] {
	return blocks.map((block) => {
		if (!isShared(block)) return block;
		const definition = findBlock(config, types.get(block.shared) ?? '')?.definition;
		// Without it, nobody could change the settings, so they keep the version they had.
		if (!definition) return block;
		const { id, shared, settings } = block;
		return { id, shared, ...pickVersion(definition.version), ...pickSettings(settings) };
	});
}

/**
 * Brings a block of a page up to date, settings included. `types` is as above. Returns the same object
 * if there is nothing to do. Throws if a migration does.
 */
export function migrateBlock(
	config: CmsConfig,
	block: PageBlock,
	types: ReadonlyMap<string, string>
): PageBlock {
	const type = isShared(block) ? types.get(block.shared) : block.type;
	const definition = findBlock(config, type ?? '')?.definition;
	if (!definition || (block.version ?? 1) >= definition.version) return block;

	const { settings, ...rest } = block;
	const migrated = pickSettings(migrateSettings(definition, block.version, settings));
	return isShared(rest)
		? { ...rest, version: definition.version, ...migrated }
		: { ...migrateContent(definition, rest), ...migrated };
}

/** Checks what a page needs apart from its blocks. */
export function validatePageSettings(
	config: CmsConfig,
	{ title, layout }: Pick<PageInput, 'title' | 'layout'>
): void {
	if (!title.trim()) throw new ContentError(m.the_page_needs_a_title());
	if (!findLayout(config, layout)) {
		throw new ContentError(m.there_is_no_layout_named({ layout }));
	}
}

/**
 * Prepares blocks for a draft. Their fields can still be empty or wrong, but only have the types
 * that the config says. `saved` is the blocks the draft has now, and `collection` the one whose
 * items the page shows.
 */
export function readDraftBlocks(
	config: CmsConfig,
	blocks: BlockInput[],
	saved: PageBlock[] = [],
	collection?: string | null
): PageBlock[] {
	return storeBlocks(config, blocks, saved, collection, ({ fields }, data) =>
		readFields(fields, data)
	);
}

/** Checks a page completely. Throws a `ContentError` that says what is wrong. */
export function validatePage(
	config: CmsConfig,
	input: PageInput,
	saved: PageBlock[] = [],
	collection?: string | null
): StoredPage {
	validatePageSettings(config, input);

	const {
		title,
		description = '',
		index = true,
		loginRequired = false,
		skipCache = false,
		image = '',
		layout
	} = input;
	const blocks = storeBlocks(
		config,
		input.blocks,
		saved,
		collection,
		(definition, data, index, connections) => {
			const subject = m.block_number({ number: index + 1, label: getLabel(definition) });
			const { fields } = definition;
			const problems = Object.entries(findConnectionIssues(fields, connections));
			if (problems.length) {
				throw invalid(
					subject,
					problems.map(([path, messages]) => `${path}: ${messages.join(', ')}`)
				);
			}
			return {
				// Nothing is typed in connected fields. The item is checked when it is published itself.
				...readFields(fields, {}),
				...validateFields(
					omitConnected(fields, connections),
					omitConnected(data, connections),
					subject
				)
			};
		}
	);
	for (const [index, block] of blocks.entries()) {
		const definition = isShared(block) ? undefined : findBlock(config, block.type)?.definition;
		if (!definition) continue;
		const { settings: fields } = definition;
		validateFields(
			fields,
			readFields(fields, block.settings),
			m.block_number({ number: index + 1, label: getLabel(definition) })
		);
	}
	return { title, description, index, loginRequired, skipCache, image, layout, blocks };
}

/**
 * Checks if a draft can go live. It may be older than the config, so it is read the same way as in
 * the editor first.
 */
export function validateDraft(
	config: CmsConfig,
	draft: StoredPage,
	collection?: string | null
): StoredPage {
	const blocks = readDraftBlocks(config, draft.blocks, draft.blocks, collection);
	return validatePage(config, { ...draft, blocks }, draft.blocks, collection);
}

/**
 * A saved block that is no longer in the config is kept as it is, so that its content is still
 * there if the block comes back.
 */
function storeBlocks(
	config: CmsConfig,
	input: BlockInput[],
	saved: PageBlock[],
	collectionName: string | null | undefined,
	readData: (
		definition: BlockDefinition,
		data: Record<string, unknown>,
		index: number,
		connections: Connections
	) => Record<string, unknown>
): PageBlock[] {
	const collection = collectionName ? findCollection(config, collectionName) : undefined;

	const blocks = input.map((block, index): PageBlock => {
		// Its content is checked when the shared block itself is published.
		// Which block it is isn't known here, so its settings are only read when a page shows them.
		if (isShared(block)) {
			const { id = crypto.randomUUID(), shared, settings } = block;
			// The editor doesn't send the version.
			const before = saved.find((other) => other.id === id);
			const version = block.version ?? before?.version;
			return { id, shared, ...pickVersion(version), ...pickSettings(settings) };
		}

		const { id, type, data } = block;
		const definition = findBlock(config, type)?.definition;
		if (!definition) {
			const unchanged = saved.find(
				(block) => !isShared(block) && block.id === id && block.type === type
			);
			if (unchanged) return unchanged;
			throw new ContentError(m.there_is_no_block_named({ type }));
		}

		const connections = readConnections(config, definition.fields, collection, block.connections);
		return {
			id: id ?? crypto.randomUUID(),
			type,
			version: definition.version,
			data: readData(definition, omitConnected(data, connections), index, connections),
			...(Object.keys(connections).length ? { connections } : {}),
			...pickSettings(readSettings(definition.settings, block.settings))
		};
	});

	if (new Set(blocks.map(({ id }) => id)).size !== blocks.length) {
		throw new ContentError(m.two_blocks_on_the_page_have_the());
	}
	return blocks;
}

/** Prepares a layout's content for a draft. Like a page's, it can still have mistakes. */
export function readDraftLayout(
	config: CmsConfig,
	name: string,
	data: Record<string, unknown>
): StoredLayout {
	const { version, fields } = requireLayout(config, name);
	return { version, data: readFields(fields, data) };
}

/** Checks if a layout's draft can go live. Throws a `ContentError` that says what is wrong. */
export function validateLayout(config: CmsConfig, name: string, draft: StoredLayout): StoredLayout {
	const definition = requireLayout(config, name);
	const { version, fields } = definition;
	const data = validateFields(
		fields,
		readFields(fields, draft.data),
		m.layout({ label: getLabel(definition) })
	);
	return { version, data };
}

function requireLayout(config: CmsConfig, name: string): LayoutDefinition {
	const definition = findLayout(config, name)?.definition;
	if (!definition) throw new ContentError(m.there_is_no_layout_named_name({ name }));
	return definition;
}

/** Prepares a shared block's content for a draft. Like a page's, it can still have mistakes. */
export function readDraftShared(
	config: CmsConfig,
	type: string,
	data: Record<string, unknown>
): SharedContent {
	const { version, fields } = requireBlock(config, type);
	return { type, version, data: readFields(fields, data) };
}

/** Checks if a shared block's draft can go live. Throws a `ContentError` that says what is wrong. */
export function validateShared(
	config: CmsConfig,
	name: string,
	{ type, data }: SharedContent
): SharedContent {
	const { version, fields } = requireBlock(config, type);
	const subject = m.shared_block({ name });
	return { type, version, data: validateFields(fields, readFields(fields, data), subject) };
}

/** The block of shared content. One that needs an item only works on a page that has one. */
function requireBlock(config: CmsConfig, type: string): BlockDefinition {
	const definition = findBlock(config, type)?.definition;
	if (!definition) throw new ContentError(m.there_is_no_block_named({ type }));
	if (definition.item) throw new ContentError(m.cant_be_shared({ label: getLabel(definition) }));
	return definition;
}

/** Prepares an item's content for a draft. Like a page's, it can still have mistakes. */
export function readDraftItem(
	config: CmsConfig,
	collection: string,
	data: Record<string, unknown>
): StoredItem {
	const { version, fields } = requireCollection(config, collection);
	return { version, data: readFields(fields, data) };
}

/** Checks if an item's draft can go live. Throws a `ContentError` that says what is wrong. */
export function validateItem(
	config: CmsConfig,
	collection: string,
	{ data }: StoredItem
): StoredItem {
	const definition = requireCollection(config, collection);
	const { version, fields } = definition;
	const label = getItemLabel(definition);
	return { version, data: validateFields(fields, readFields(fields, data), label) };
}

export function requireCollection(config: CmsConfig, name: string): CollectionDefinition {
	const definition = findCollection(config, name);
	if (!definition) throw new ContentError(m.there_is_no_collection_named({ name }));
	return definition;
}

/** Whether a block works on a page: those that need an item only do on the one for its collection. */
export function fitsPage(
	{ item }: BlockDefinition,
	collection: string | null | undefined
): boolean {
	return !item || item.name === collection;
}

/** Refuses blocks that need an item the page doesn't have. */
export function checkItemBlocks(
	config: CmsConfig,
	blocks: (BlockInput | PageBlock)[],
	collection: string | null | undefined
): void {
	for (const block of blocks) {
		const definition = isShared(block) ? undefined : findBlock(config, block.type)?.definition;
		if (definition?.item && !fitsPage(definition, collection)) {
			throw new ContentError(
				m.only_works_on_the_page_for_the({
					label: getLabel(definition),
					label2: getLabel(definition.item)
				})
			);
		}
	}
}

/** The collections whose items visitors can choose, to filter the lists on a page. */
export function findPageOptions(config: CmsConfig, page: CompletePage): CollectionDefinition[] {
	const found = page.blocks.flatMap(({ type, connections }) => {
		const fields = findBlock(config, type)?.definition.fields ?? {};
		return findOptionCollections(config, fields, connections);
	});
	return [...new Map(found.map((collection) => [collection.name, collection])).values()];
}

/** What to load for the lists of items on a page, its layout's included. */
export function findPageLists(
	config: CmsConfig,
	page: CompletePage,
	sources: Omit<PageItems, keyof LoadedItems> = {}
): Map<ListId, ItemsQuery> {
	const definitions = [
		findLayout(config, page.layout)?.definition,
		...page.blocks.map(({ type }) => findBlock(config, type)?.definition)
	];
	const lists = new Map<ListId, ItemsQuery>(
		definitions
			.flatMap((definition) => findItemsFields(definition?.fields ?? {}))
			.map((field) => [field, field])
	);

	for (const { id, type, connections } of page.blocks) {
		const fields = findBlock(config, type)?.definition.fields ?? {};
		for (const [key, query] of findConnectedLists(config, fields, connections, sources)) {
			lists.set(listKey(id, key), query);
		}
	}
	return lists;
}

/** Finds something in all that editors entered for a page, its layout's content included. */
export function findInPage(
	config: CmsConfig,
	page: CompletePage,
	layout: StoredLayout | undefined,
	find: FindInFields
): string[] {
	const layoutFields = findLayout(config, page.layout)?.definition.fields ?? {};
	return [
		...find(layoutFields, layout?.data),
		...page.blocks.flatMap(({ type, data, connections, settings }) => {
			const definition = findBlock(config, type)?.definition;
			if (!definition) return [];
			return [
				...find(definition.fields, data),
				...find(definition.settings, settings),
				...findInConnections(config, definition.fields, connections, find)
			];
		})
	];
}

/**
 * Prepares saved content for rendering. The config may have changed since it was saved, so this
 * never throws: missing fields get defaults, and blocks that no longer exist are left out. So are
 * blocks that need an item the page doesn't have.
 */
export function readPage(
	config: CmsConfig,
	page: CompletePage,
	layout: StoredLayout | undefined,
	files: MediaFiles = new Map(),
	{ item, params, options, ...loaded }: PageItems = {}
): Omit<PageContent, 'breadcrumbs'> {
	const layoutFields = findLayout(config, page.layout)?.definition.fields ?? {};
	const shownItem = item && showItem(item.collection.fields, item, files, loaded);

	return {
		...readHead(page, item, shownItem, files),
		layout: { name: page.layout, data: showFields(layoutFields, layout?.data, files, loaded) },
		blocks: page.blocks.flatMap(({ id, type, data, connections, settings }) => {
			const definition = findBlock(config, type)?.definition;
			if (!definition || !fitsPage(definition, item?.collection.name)) return [];

			const filled = fillConnections(config, { id, data, connections }, definition.fields, {
				item,
				params,
				options,
				...loaded
			});
			// Read by the block's own fields, so that it never gets anything they don't allow.
			const shown = showFields(definition.fields, filled, files, loaded);
			const props = {
				...shown,
				...(definition.item ? { item: shownItem } : {}),
				...(Object.keys(definition.settings).length
					? { settings: showFields(definition.settings, settings, files, loaded) }
					: {})
			};
			return [{ id, type, data: props }];
		})
	};
}

/** What the app's code says about the page of an item. `shown` is the item as components get it. */
export function describeItemPage(
	collection: CollectionDefinition,
	shown: Record<string, unknown>
): ItemPage | undefined {
	// The collection's own type for its items is no longer known here.
	return collection.page?.(shown as Parameters<NonNullable<typeof collection.page>>[0]);
}

/** What is for browsers and search engines: the item's, if the page shows one. */
function readHead(
	{ title, description = '', index = true, image: imageId }: StoredPage,
	item: PageItem | undefined,
	shown: Record<string, unknown> | undefined,
	files: MediaFiles
): Pick<PageContent, 'title' | 'description' | 'index' | 'image'> {
	const image = imageId ? files.get(imageId)?.image : undefined;
	if (!item || !shown) return { title, description, index, image };

	const { collection, data } = item;
	const head = describeItemPage(collection, shown);
	return {
		title: head?.title || summarize(collection.fields, data) || title,
		description: head?.description || description,
		index: index && head?.index !== false,
		image: head?.image ?? image
	};
}

function validateFields(fields: Fields, data: unknown, subject: string): Record<string, unknown> {
	const result = v.safeParse(fieldsSchema(fields), data);
	if (result.success) return result.output;

	const problems = result.issues.map(
		(issue) => `${v.getDotPath(issue) ?? 'content'}: ${issue.message}`
	);
	throw invalid(subject, problems);
}

const invalid = (subject: string, problems: string[]) =>
	new ContentError(m.is_not_valid({ subject, problems: problems.join('; ') }));
