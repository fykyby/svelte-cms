import * as v from 'valibot';
import { findLayout, type CmsConfig } from './config.js';
import { showFields } from './fields.js';
import { listSchema, type Paginated } from './pagination.js';

/** About how many characters search results have room for. Really, it depends on their width. */
export const TITLE_LENGTH = 60;
export const DESCRIPTION_LENGTH = 160;

/** What the SEO check looks for, in the order of its filter. */
export const SEO_PROBLEMS = {
	title: 'Titles',
	description: 'Descriptions',
	links: 'Broken links',
	redirects: 'Redirects',
	headings: 'Headings',
	alt: 'Missing alt texts',
	unlinked: 'Not linked',
	hidden: 'Hidden from search'
};

export type SeoProblemKind = keyof typeof SEO_PROBLEMS;

/** How many pages are opened to check their headings, as that takes much longer than the rest. */
export const MAX_OPENED_PAGES = 500;

export interface SeoProblem {
	kind: SeoProblemKind;
	text: string;
}

/** Something live with problems. */
export interface SeoResult {
	type: 'page' | 'item' | 'layout' | 'shared-block' | 'redirect';
	/** For a layout, its name. */
	id: string;
	/** Only for items. */
	collection?: string;
	/** Its path, or its name if it has none. */
	label: string;
	/** Its title in search results, or what it is if it has none. */
	title: string;
	problems: SeoProblem[];
}

export interface SeoReport extends Paginated<SeoResult> {
	/**
	 * How many have each kind of problem, whichever one is asked for. That of `headings` is missing
	 * unless they are asked for, as only then the pages are opened.
	 */
	counts: Record<Exclude<SeoProblemKind, 'headings'>, number> & { headings?: number };
	/** How many pages weren't opened to check their headings, though they should have been. */
	unopened: number;
}

export const listSeoSchema = v.object({
	page: listSchema.entries.page,
	/** Leaves out what doesn't have this problem. */
	problem: v.optional(v.picklist(Object.keys(SEO_PROBLEMS) as SeoProblemKind[]))
});

export type SeoQuery = v.InferOutput<typeof listSeoSchema>;

/** Reads an address like `?problem=links&page=2`. */
export function readSeoQuery(url: { searchParams: Pick<URLSearchParams, 'get'> }): SeoQuery {
	const page = Number(url.searchParams.get('page'));
	const problem = url.searchParams.get('problem');
	return {
		page: v.is(listSeoSchema.entries.page, page) ? page : 1,
		...(v.is(listSeoSchema.entries.problem, problem) ? { problem } : {})
	};
}

/** The opposite: what goes after the path in an address. */
export function writeSeoQuery({ page, problem }: SeoQuery): string {
	const params = [problem ? `problem=${problem}` : '', page > 1 ? `page=${page}` : ''];
	const query = params.filter(Boolean).join('&');
	return query && `?${query}`;
}

/** The title that browsers and search engines get, as the layout writes it. `data` is what it has saved. */
export function getFullTitle(
	config: CmsConfig,
	layout: string,
	data: unknown,
	title: string
): string {
	const definition = findLayout(config, layout)?.definition;
	try {
		return definition?.title?.(title, showFields(definition.fields, data, new Map())) ?? title;
	} catch {
		// The app's code may not expect a draft that isn't finished.
		return title;
	}
}

/** Shortens a text between two words, like search results do. */
export function shorten(text: string, length: number): string {
	if (text.length <= length) return text;
	const start = text.slice(0, length);
	const end = /\s/.test(text.charAt(length)) ? length : start.search(/\s\S*$/);
	return `${(end > 0 ? start.slice(0, end) : start).trimEnd()} …`;
}

/** Names the first ones of a longer list, such as `/a, /b and 3 more`. */
export function nameSome(names: string[], most = 3): string {
	const more = names.length - most;
	return names.slice(0, most).join(', ') + (more > 0 ? ` and ${more} more` : '');
}
