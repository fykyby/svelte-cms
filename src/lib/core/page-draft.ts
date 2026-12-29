import * as v from 'valibot';
import type { StoredBlock } from './content.js';
import { pageIdSchema, type PageSummary } from './page-settings.js';

/** A page as the editor loads it. Its blocks are as saved, so they may be older than the config. */
export interface PageDraft extends PageSummary {
	blocks: StoredBlock[];
}

/** What the editor sends. The blocks' data is checked against the config when it is saved. */
export const savePageSchema = v.object({
	...pageIdSchema.entries,
	/** The blocks as JSON: their fields depend on the config, so they can't be form fields. */
	blocks: v.pipe(
		v.string(),
		v.parseJson(),
		v.array(
			v.object({
				id: v.pipe(v.string(), v.nonEmpty(), v.maxLength(64)),
				type: v.string(),
				data: v.record(v.string(), v.unknown())
			})
		)
	)
});
