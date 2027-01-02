import type { Component } from 'svelte';
import { getLabel } from './labels.js';
import type {
	BlockDefinition,
	BlockProps,
	CollectionDefinition,
	LayoutDefinition,
	LayoutProps
} from './definitions.js';
import { toDay } from './days.js';
import { getFormats, type Format } from './formats.js';
import { findItemsFields } from './items.js';
import { findRelations } from './relations.js';

/** Once registered, a component's exact props are no longer known. */
type AnyComponent = Component<Record<string, unknown>>;

export interface RegisteredBlock {
	definition: BlockDefinition;
	component: AnyComponent;
}

export interface RegisteredLayout {
	definition: LayoutDefinition;
	component: AnyComponent;
}

export interface CmsConfig {
	blocks: RegisteredBlock[];
	layouts: RegisteredLayout[];
	collections?: CollectionDefinition[];
	/** The language of the site, such as `en` or `pl`, for its dates and numbers. Defaults to `en`. */
	locale?: string;
	/** Where the site is, such as `Europe/Warsaw`: decides when a new day starts. Defaults to `UTC`. */
	timeZone?: string;
	/** More ways to show values as text, besides the built-in ones. */
	formats?: Format[];
}

/** Pairs a block with its component. The component can only use props the block's fields provide. */
export function block<D extends BlockDefinition>(
	definition: D,
	component: Component<BlockProps<D>>
): RegisteredBlock {
	return { definition, component: component as unknown as AnyComponent };
}

/** Pairs a layout with its component. */
export function layout<D extends LayoutDefinition>(
	definition: D,
	component: Component<LayoutProps<D>>
): RegisteredLayout {
	return { definition, component: component as unknown as AnyComponent };
}

export function defineConfig(config: CmsConfig): CmsConfig {
	assertUniqueNames(
		'block',
		config.blocks.map(({ definition }) => definition)
	);
	assertUniqueNames(
		'layout',
		config.layouts.map(({ definition }) => definition)
	);
	assertUniqueNames('collection', config.collections ?? []);
	assertUniqueNames('format', getFormats(config));
	// Throws if there is no such time zone.
	toDay(new Date(), config.timeZone);
	assertCollections(config);
	return config;
}

export function findBlock(config: CmsConfig, name: string): RegisteredBlock | undefined {
	return config.blocks.find(({ definition }) => definition.name === name);
}

/** What a block is called in the admin panel, also one that is no longer in the config. */
export function getBlockLabel(config: CmsConfig, name: string): string {
	const found = findBlock(config, name);
	return found ? getLabel(found.definition) : name;
}

export function findLayout(config: CmsConfig, name: string): RegisteredLayout | undefined {
	return config.layouts.find(({ definition }) => definition.name === name);
}

export function findCollection(config: CmsConfig, name: string): CollectionDefinition | undefined {
	return config.collections?.find((collection) => collection.name === name);
}

/** The collections whose items visitors can see. */
export const getPublicCollections = ({ collections = [] }: CmsConfig): CollectionDefinition[] =>
	collections.filter((collection) => !collection.private);

/** Like `findCollection`, for everything that ends up on a page. */
export function findPublicCollection(
	config: CmsConfig,
	name: string
): CollectionDefinition | undefined {
	return getPublicCollections(config).find((collection) => collection.name === name);
}

/** Checks that the collections that blocks and layouts use are in the config. */
function assertCollections(config: CmsConfig) {
	for (const { definition } of [...config.blocks, ...config.layouts]) {
		const lists = findItemsFields(definition.fields);
		const used = lists.map(({ collection }) => collection);
		if (definition.type === 'block' && definition.item) used.push(definition.item);
		assertListed(config, definition.name, used);
		assertPublic(definition.name, used);

		const settings = definition.type === 'block' ? definition.settings : {};
		if ([definition.fields, settings].some((fields) => findRelations(fields).length)) {
			throw new Error(
				`CMS config: "${definition.name}" can't have a \`relation\`, as only collections can`
			);
		}
		// It would go to its next page together with the list on the page itself.
		if (definition.type === 'layout' && lists.some(({ paginated }) => paginated)) {
			throw new Error(`CMS config: lists in the layout "${definition.name}" need a \`limit\``);
		}
	}

	for (const { name, fields, private: isPrivate } of config.collections ?? []) {
		const used = findRelations(fields).map(({ field }) => field.collection);
		assertListed(config, name, used);
		if (!isPrivate) assertPublic(name, used);
	}
}

function assertListed(config: CmsConfig, user: string, used: CollectionDefinition[]) {
	const missing = used.find((collection) => !findCollection(config, collection.name));
	if (missing) {
		throw new Error(
			`CMS config: "${user}" uses the collection "${missing.name}", which isn't in \`collections\``
		);
	}
}

/** What a page shows can't lead to a private item, not even by mistake. */
function assertPublic(user: string, used: CollectionDefinition[]) {
	const hidden = used.find((collection) => collection.private);
	if (hidden) {
		throw new Error(
			`CMS config: "${user}" can't use the collection "${hidden.name}", which is private`
		);
	}
}

function assertUniqueNames(kind: string, items: { name: string }[]) {
	const names = new Set<string>();

	for (const { name } of items) {
		if (names.has(name)) {
			throw new Error(`CMS config: two ${kind}s are named "${name}"`);
		}
		names.add(name);
	}
}
