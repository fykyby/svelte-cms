import * as v from 'valibot';
import type { PageStatus } from './page-settings.js';
import type { PreviewTarget } from './preview.js';
import { publishEntries, revisionSchema } from './revisions.js';

/** `empty` means that nothing was ever saved for the layout. */
export type LayoutStatus = PageStatus | 'empty';

export interface LayoutSummary {
	name: string;
	label: string;
	status: LayoutStatus;
}

/** A layout as the editor loads it. Its data is as saved, so it may be older than the config. */
export interface LayoutDraft extends LayoutSummary {
	data: Record<string, unknown>;
	/** Of the content above. */
	revision: number;
	/** On one of the pages that use it. */
	preview: PreviewTarget;
}

export const layoutNameSchema = v.object({ name: v.pipe(v.string(), v.nonEmpty()) });

/** What the editor sends. The data can have mistakes until the layout is published. */
export const saveLayoutSchema = v.object({
	...layoutNameSchema.entries,
	/** The one that the data is based on. */
	revision: revisionSchema,
	/** As JSON: the fields depend on the config, so they can't be form fields. */
	data: v.pipe(v.string(), v.parseJson(), v.record(v.string(), v.unknown()))
});

export const publishLayoutSchema = v.object({ ...layoutNameSchema.entries, ...publishEntries });

export const discardLayoutDraftSchema = publishLayoutSchema;
