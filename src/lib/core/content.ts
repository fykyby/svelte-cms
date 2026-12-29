import * as v from 'valibot';
import { findBlock, findLayout, type CmsConfig } from './config.js';
import { fieldsSchema, findMediaIds, showFields, type Fields, type MediaFiles } from './fields.js';

/** A block as it is saved. `version` is the definition's version at that time. */
export interface StoredBlock {
	id: string;
	type: string;
	version: number;
	data: Record<string, unknown>;
}

export interface StoredPage {
	title: string;
	/** For search engines. Pages saved before it was added don't have it. */
	description?: string;
	layout: string;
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
	blocks: { id?: string; type: string; data: Record<string, unknown> }[];
}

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
 * Checks a page before it is saved. Throws a `ContentError` that says what is wrong.
 *
 * `saved` is the blocks the page has now. One that is no longer in the config is kept as it is,
 * so that its content is still there if the block comes back.
 */
export function validatePage(
	config: CmsConfig,
	input: PageInput,
	saved: StoredBlock[] = []
): StoredPage {
	validatePageSettings(config, input);

	const blocks = input.blocks.map(({ id, type, data }, index): StoredBlock => {
		const definition = findBlock(config, type)?.definition;
		if (!definition) {
			const unchanged = saved.find((block) => block.id === id && block.type === type);
			if (unchanged) return unchanged;
			throw new ContentError(`There is no block named "${type}"`);
		}

		return {
			id: id ?? crypto.randomUUID(),
			type,
			version: definition.version,
			data: validateFields(definition.fields, data, `Block ${index + 1} (${type})`)
		};
	});

	if (new Set(blocks.map(({ id }) => id)).size !== blocks.length) {
		throw new ContentError('Two blocks on the page have the same id');
	}

	const { title, description = '', layout } = input;
	return { title, description, layout, blocks };
}

/** Checks a layout's content before it is saved. */
export function validateLayout(
	config: CmsConfig,
	name: string,
	data: Record<string, unknown>
): StoredLayout {
	const definition = findLayout(config, name)?.definition;
	if (!definition) throw new ContentError(`There is no layout named "${name}"`);

	return {
		version: definition.version,
		data: validateFields(definition.fields, data, `Layout (${name})`)
	};
}

/** The ids of the files a page needs, its layout's included. */
export function findPageMedia(
	config: CmsConfig,
	page: StoredPage,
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
	page: StoredPage,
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
