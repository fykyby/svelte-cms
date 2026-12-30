import * as v from 'valibot';
import { findTemplatePathProblem } from './item-paths.js';
import { listSchema } from './pagination.js';
import { findPathProblem, normalizePath } from './paths.js';

export const listPagesSchema = v.object({
	...listSchema.entries,
	/** Leaves out the pages that show the items of a collection. */
	singleOnly: v.optional(v.boolean(), false)
});

export type ListPagesQuery = v.InferInput<typeof listPagesSchema>;

export const pageIdSchema = v.object({ id: v.pipe(v.string(), v.uuid()) });

const createPathSchema = (findProblem: (path: string) => string | undefined) =>
	v.pipe(
		v.string('Enter a path'),
		v.trim(),
		v.nonEmpty('Enter a path. The home page is "/"'),
		v.maxLength(1024, 'Use a shorter path'),
		v.check(
			(path) => findProblem(path) === undefined,
			({ input }) => findProblem(input) ?? ''
		),
		v.transform(normalizePath)
	);

export const pathSchema = createPathSchema(findPathProblem);

/** A path that can end with `/[slug]`, to stand for all items of a collection, with their relations before it. */
export const templatePathSchema = createPathSchema(findTemplatePathProblem);

/** What is set for a page apart from its blocks. */
export const pageSettingsSchema = v.object({
	title: v.pipe(v.string('Enter a title'), v.trim(), v.nonEmpty('Enter a title')),
	path: templatePathSchema,
	description: v.optional(
		v.pipe(v.string(), v.trim(), v.maxLength(500, 'Use at most 500 characters')),
		''
	),
	layout: v.pipe(v.string('Choose a layout'), v.nonEmpty('Choose a layout'))
});

export const createPageSchema = v.object({
	...pageSettingsSchema.entries,
	/** The collection whose items the page shows. Empty for a normal page. It can't change later. */
	collection: v.optional(v.string(), '')
});

export const editPageSchema = v.object({ ...pageIdSchema.entries, ...pageSettingsSchema.entries });

export type PageSettings = v.InferOutput<typeof pageSettingsSchema>;

/** `changed` means it is live, but the draft is different. */
export type PageStatus = 'draft' | 'changed' | 'published';

/** A row in the admin panel's list of pages. */
export interface PageSummary extends PageSettings {
	id: string;
	/** The collection whose items it shows, one at a time. */
	collection: string | null;
	status: PageStatus;
}
