import * as v from 'valibot';
import { m } from '../paraglide/messages.js';
import { MAX_ROWS } from './bulk.js';
import { findTemplatePathProblem } from './item-paths.js';
import { findPathProblem, normalizePath } from './paths.js';

export const pageIdSchema = v.object({ id: v.pipe(v.string(), v.uuid()) });

const createPathSchema = (findProblem: (path: string) => string | undefined) =>
	v.pipe(
		v.string(m.enter_a_path),
		v.trim(),
		v.nonEmpty(m.enter_a_path_the_home_page_is),
		v.maxLength(1024, m.use_a_shorter_path),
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
	title: v.pipe(v.string(m.enter_a_title), v.trim(), v.nonEmpty(m.enter_a_title)),
	path: templatePathSchema,
	description: v.optional(
		v.pipe(v.string(), v.trim(), v.maxLength(500, m.use_at_most_500_characters)),
		''
	),
	layout: v.pipe(v.string(m.choose_a_layout), v.nonEmpty(m.choose_a_layout)),
	/** Whether search engines can list it. Missing in a form while its switch is off. */
	index: v.optional(v.boolean(), false),
	/** Whether only visitors who are logged in can see it. */
	loginRequired: v.optional(v.boolean(), false),
	/** Whether it is made anew for each visit, as something on it varies. */
	skipCache: v.optional(v.boolean(), false),
	/** The id of the image that shared links show. Empty for the one of the site. */
	image: v.optional(v.union([v.literal(''), v.pipe(v.string(), v.uuid())]), '')
});

export const createPageSchema = v.object({
	...pageSettingsSchema.entries,
	/** The collection whose items the page shows. Empty for a normal page. It can't change later. */
	collection: v.optional(v.string(), '')
});

export const editPageSchema = v.object({ ...pageIdSchema.entries, ...pageSettingsSchema.entries });

/** The `id` is that of the page to copy. The settings are those of the new one. */
export const duplicatePageSchema = editPageSchema;

/** What search results show for a page, to change that of several at once. */
export interface PageHead extends Pick<
	PageSummary,
	'id' | 'path' | 'title' | 'description' | 'status'
> {
	/** Whether visitors still get another title or description, as these aren't published yet. */
	waits: boolean;
}

export const savePageHeadsSchema = v.object({
	/** JSON, as a form field is text. */
	changes: v.pipe(
		v.string(),
		v.parseJson(),
		v.array(
			v.object({
				...pageIdSchema.entries,
				title: pageSettingsSchema.entries.title,
				description: pageSettingsSchema.entries.description
			})
		),
		v.minLength(1, m.change_something_first),
		v.maxLength(MAX_ROWS, m.change_fewer_at_once)
	),
	/** Whether to change what visitors see now, too. */
	live: v.optional(v.boolean(), false)
});

export type PageSettings = v.InferOutput<typeof pageSettingsSchema>;

/** `changed` means it is live, but the draft is different. */
export type PageStatus = 'draft' | 'changed' | 'published';

/** A row in the admin panel's list of pages. */
export interface PageSummary extends PageSettings {
	id: string;
	/** The collection whose items it shows, one at a time. */
	collection: string | null;
	status: PageStatus;
	createdAt: Date;
	/** When anything about it was last saved. */
	updatedAt: Date;
	/** When what visitors see last changed. Null if it isn't live. */
	liveUpdatedAt: Date | null;
}
