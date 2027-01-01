import * as v from 'valibot';
import type { PageBlock } from './content.js';
import { pageIdSchema, type PageSummary } from './page-settings.js';
import type { PreviewTarget } from './preview.js';
import { publishEntries, revisionSchema } from './revisions.js';
import type { SharedBlockInfo } from './shared-blocks.js';

/** A page as the editor loads it. Its blocks are as saved, so they may be older than the config. */
export interface PageDraft extends PageSummary {
	blocks: PageBlock[];
	/** Of the blocks. The settings don't count, as saving them leaves the blocks alone. */
	revision: number;
	/** The shared blocks among them. */
	sharedBlocks: SharedBlockInfo[];
	preview: PreviewTarget;
}

const blockId = v.pipe(v.string(), v.nonEmpty(), v.maxLength(64));
const values = v.record(v.string(), v.unknown());

/** What the editor sends. The blocks' data can have mistakes until the page is published. */
export const savePageSchema = v.object({
	...pageIdSchema.entries,
	/** The one that the blocks are based on. */
	revision: revisionSchema,
	/** The blocks as JSON: their fields depend on the config, so they can't be form fields. */
	blocks: v.pipe(
		v.string(),
		v.parseJson(),
		v.array(
			v.union([
				v.object({
					id: blockId,
					shared: v.pipe(v.string(), v.uuid()),
					settings: v.optional(values)
				}),
				v.object({
					id: blockId,
					type: v.string(),
					data: values,
					connections: v.optional(values),
					settings: v.optional(values)
				})
			])
		)
	)
});

export const publishPageSchema = v.object({ ...pageIdSchema.entries, ...publishEntries });

export const discardPageDraftSchema = publishPageSchema;
