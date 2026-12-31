import * as v from 'valibot';

/**
 * Counts how often the content of a draft was saved. An editor sends the one it started from, so that
 * it can't overwrite what someone else saved in the meantime. 0 means that nothing was saved yet.
 */
export const revisionSchema = v.pipe(v.number(), v.integer(), v.minValue(0));

/** Lists publish whatever is saved, so only editors send the revision that they show. */
export const publishEntries = { revision: v.optional(revisionSchema) };

/** A draft as it is now, for an editor that started from an older one. */
export interface NewerDraft<Content> {
	revision: number;
	content: Content;
}

/** Either the draft was changed, or nothing was, because there is a `newer` one. */
export type DraftResult<Content> =
	{ revision: number; newer?: undefined } | { newer: NewerDraft<Content> };
