import * as v from 'valibot';
import { m } from '../paraglide/messages.js';
import type { PageStatus } from './page-settings.js';
import type { PreviewTarget } from './preview.js';
import { publishEntries, revisionSchema } from './revisions.js';

/** What the page editor shows for a shared block. */
export interface SharedBlockInfo {
	id: string;
	name: string;
	/** The name of the block it was made from. */
	type: string;
	status: PageStatus;
}

export interface SharedBlockSummary extends SharedBlockInfo {
	/** How many pages have it, in their draft or live version. */
	pages: number;
	/** On how many of them visitors see it. */
	livePages: number;
}

/** A shared block as the editor loads it. Its data is as saved, so it may be older than the config. */
export interface SharedBlockDraft extends SharedBlockSummary {
	data: Record<string, unknown>;
	/** Of the content above. */
	revision: number;
	/** On one of the pages that have it. */
	preview: PreviewTarget;
}

const name = v.pipe(
	v.string(m.enter_a_name_for_it),
	v.trim(),
	v.nonEmpty(m.enter_a_name_for_it),
	v.maxLength(100, m.use_at_most_100_characters)
);

/** As JSON: the fields depend on the config, so they can't be form fields. */
const data = v.pipe(v.string(), v.parseJson(), v.record(v.string(), v.unknown()));

export const sharedBlockIdSchema = v.object({ id: v.pipe(v.string(), v.uuid()) });

export const createSharedBlockSchema = v.object({
	name,
	type: v.pipe(v.string(m.choose_a_block), v.nonEmpty(m.choose_a_block)),
	/** The content of the block it is made from. Empty for a new one. */
	data: v.optional(data, '{}')
});

export const renameSharedBlockSchema = v.object({ ...sharedBlockIdSchema.entries, name });

/** The `id` is that of the block to copy, and the name is for the new one. */
export const duplicateSharedBlockSchema = renameSharedBlockSchema;

/** What the editor sends. The data can have mistakes until the block is published. */
export const saveSharedBlockSchema = v.object({
	...sharedBlockIdSchema.entries,
	/** The one that the data is based on. */
	revision: revisionSchema,
	data
});

export const publishSharedBlockSchema = v.object({
	...sharedBlockIdSchema.entries,
	...publishEntries
});

export const discardSharedBlockDraftSchema = publishSharedBlockSchema;
