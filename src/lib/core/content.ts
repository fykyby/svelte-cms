import * as v from 'valibot';
import { findBlock, findLayout, type CmsConfig } from './config.js';
import type { BlockDefinition, LayoutDefinition } from './definitions.js';
import {
	fieldsSchema,
	findMediaIds,
	readFields,
	showFields,
	type Fields,
	type MediaFiles
} from './fields.js';

/** A block as it is saved. `version` is the definition's version at that time. */
export interface StoredBlock {
	id: string;
	type: string;
	version: number;
	data: Record<string, unknown>;
}

/** Stands for a shared block, whose content is saved once for all pages. */
export interface SharedReference {
	/** Belongs to the place on the page, not to the shared block. */
	id: string;
	/** The id of the shared block. */
	shared: string;
}

export type PageBlock = StoredBlock | SharedReference;

/** The live content of a shared block. Its version is the definition's version at that time. */
export type SharedContent = Omit<StoredBlock, 'id'>;

export interface StoredPage {
	title: string;
	/** For search engines. Pages saved before it was added don't have it. */
	description?: string;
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

/** A page to save. New blocks have no `id` yet. */
export interface PageInput {
	title: string;
	description?: string;
	layout: string;
	blocks: BlockInput[];
}

export type BlockInput =
	{ id?: string; type: string; data: Record<string, unknown> } | { id?: string; shared: string };

/** A page ready to render: every block exists in the config and has all of its fields. */
export interface PageContent {
	title: string;
	description: string;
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
		return content ? [{ ...content, id: block.id }] : [];
	});
	return { ...page, blocks };
}

/** Checks what a page needs apart from its blocks. */
export function validatePageSettings(
	config: CmsConfig,
	{ title, layout }: Pick<PageInput, 'title' | 'layout'>
): void {
	if (!title.trim()) throw new ContentError('The page needs a title');
	if (!findLayout(config, layout)) {
		throw new ContentError(`There is no layout named "${layout}"`);
	}
}

/**
 * Prepares blocks for a draft. Their fields can still be empty or wrong, but only have the types
 * that the config says. `saved` is the blocks the draft has now.
 */
export function readDraftBlocks(
	config: CmsConfig,
	blocks: BlockInput[],
	saved: PageBlock[] = []
): PageBlock[] {
	return storeBlocks(config, blocks, saved, ({ fields }, data) => readFields(fields, data));
}

/** Checks a page completely. Throws a `ContentError` that says what is wrong. */
export function validatePage(
	config: CmsConfig,
	input: PageInput,
	saved: PageBlock[] = []
): StoredPage {
	validatePageSettings(config, input);

	const { title, description = '', layout } = input;
	const blocks = storeBlocks(config, input.blocks, saved, ({ fields, label }, data, index) =>
		validateFields(fields, data, `Block ${index + 1} (${label})`)
	);
	return { title, description, layout, blocks };
}

/**
 * Checks if a draft can go live. It may be older than the config, so it is read the same way as in
 * the editor first.
 */
export function validateDraft(config: CmsConfig, draft: StoredPage): StoredPage {
	const blocks = readDraftBlocks(config, draft.blocks, draft.blocks);
	return validatePage(config, { ...draft, blocks }, draft.blocks);
}

/**
 * A saved block that is no longer in the config is kept as it is, so that its content is still
 * there if the block comes back.
 */
function storeBlocks(
	config: CmsConfig,
	input: BlockInput[],
	saved: PageBlock[],
	readData: (definition: BlockDefinition, data: unknown, index: number) => Record<string, unknown>
): PageBlock[] {
	const blocks = input.map((block, index): PageBlock => {
		// Its content is checked when the shared block itself is published.
		if (isShared(block)) return { id: block.id ?? crypto.randomUUID(), shared: block.shared };

		const { id, type, data } = block;
		const definition = findBlock(config, type)?.definition;
		if (!definition) {
			const unchanged = saved.find(
				(block) => !isShared(block) && block.id === id && block.type === type
			);
			if (unchanged) return unchanged;
			throw new ContentError(`There is no block named "${type}"`);
		}

		return {
			id: id ?? crypto.randomUUID(),
			type,
			version: definition.version,
			data: readData(definition, data, index)
		};
	});

	if (new Set(blocks.map(({ id }) => id)).size !== blocks.length) {
		throw new ContentError('Two blocks on the page have the same id');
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
	const { version, fields, label } = requireLayout(config, name);
	const data = validateFields(fields, readFields(fields, draft.data), `Layout (${label})`);
	return { version, data };
}

function requireLayout(config: CmsConfig, name: string): LayoutDefinition {
	const definition = findLayout(config, name)?.definition;
	if (!definition) throw new ContentError(`There is no layout named "${name}"`);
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
	const subject = `Shared block “${name}”`;
	return { type, version, data: validateFields(fields, readFields(fields, data), subject) };
}

function requireBlock(config: CmsConfig, type: string): BlockDefinition {
	const definition = findBlock(config, type)?.definition;
	if (!definition) throw new ContentError(`There is no block named "${type}"`);
	return definition;
}

/** The ids of the files a page needs, its layout's included. */
export function findPageMedia(
	config: CmsConfig,
	page: CompletePage,
	layout: StoredLayout | undefined
): string[] {
	const layoutFields = findLayout(config, page.layout)?.definition.fields ?? {};
	const ids = [
		...findMediaIds(layoutFields, layout?.data),
		...page.blocks.flatMap(({ type, data }) =>
			findMediaIds(findBlock(config, type)?.definition.fields ?? {}, data)
		)
	];

	return [...new Set(ids)];
}

/**
 * Prepares saved content for rendering. The config may have changed since it was saved, so this
 * never throws: missing fields get defaults, and blocks that no longer exist are left out.
 */
export function readPage(
	config: CmsConfig,
	page: CompletePage,
	layout: StoredLayout | undefined,
	files: MediaFiles = new Map()
): PageContent {
	const layoutFields = findLayout(config, page.layout)?.definition.fields ?? {};

	return {
		title: page.title,
		description: page.description ?? '',
		layout: { name: page.layout, data: showFields(layoutFields, layout?.data, files) },
		blocks: page.blocks.flatMap(({ id, type, data }) => {
			const definition = findBlock(config, type)?.definition;
			return definition ? [{ id, type, data: showFields(definition.fields, data, files) }] : [];
		})
	};
}

function validateFields(fields: Fields, data: unknown, subject: string): Record<string, unknown> {
	const result = v.safeParse(fieldsSchema(fields), data);
	if (result.success) return result.output;

	const problems = result.issues.map(
		(issue) => `${v.getDotPath(issue) ?? 'content'}: ${issue.message}`
	);
	throw new ContentError(`${subject} is not valid. ${problems.join('; ')}`);
}
