import * as v from 'valibot';
import type { PageBlock } from './content.js';
import { pageIdSchema, type PageSummary } from './page-settings.js';
import type { PreviewTarget } from './preview.js';
import type { SharedBlockInfo } from './shared-blocks.js';

/** A page as the editor loads it. Its blocks are as saved, so they may be older than the config. */
export interface PageDraft extends PageSummary {
	blocks: PageBlock[];
	/** The shared blocks among them. */
	sharedBlocks: SharedBlockInfo[];
	preview: PreviewTarget;
}

const blockId = v.pipe(v.string(), v.nonEmpty(), v.maxLength(64));
const values = v.record(v.string(), v.unknown());

/** What the editor sends. The blocks' data can have mistakes until the page is published. */
export const savePageSchema = v.object({
	...pageIdSchema.entries,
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
