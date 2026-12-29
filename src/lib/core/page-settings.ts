import * as v from 'valibot';
import { findPathProblem, normalizePath } from './paths.js';

export const pageIdSchema = v.object({ id: v.pipe(v.string(), v.uuid()) });

export const pathSchema = v.pipe(
	v.string('Enter a path'),
	v.trim(),
	v.nonEmpty('Enter a path. The home page is "/"'),
	v.maxLength(1024, 'Use a shorter path'),
	v.check(
		(path) => findPathProblem(path) === undefined,
		({ input }) => findPathProblem(input) ?? ''
	),
	v.transform(normalizePath)
);

/** What is set for a page apart from its blocks. */
export const pageSettingsSchema = v.object({
	title: v.pipe(v.string('Enter a title'), v.trim(), v.nonEmpty('Enter a title')),
	path: pathSchema,
	description: v.optional(
		v.pipe(v.string(), v.trim(), v.maxLength(500, 'Use at most 500 characters')),
		''
	),
	layout: v.pipe(v.string('Choose a layout'), v.nonEmpty('Choose a layout'))
});

export const editPageSchema = v.object({ ...pageIdSchema.entries, ...pageSettingsSchema.entries });

export type PageSettings = v.InferOutput<typeof pageSettingsSchema>;

/** `changed` means it is live, but the draft is different. */
export type PageStatus = 'draft' | 'changed' | 'published';

/** A row in the admin panel's list of pages. */
export interface PageSummary extends PageSettings {
	id: string;
	status: PageStatus;
}
