import * as v from 'valibot';
import { m } from '../paraglide/messages.js';
import { findLayout, type CmsConfig } from './config.js';
import { showFields } from './fields.js';
import { listSchema, type Paginated } from './pagination.js';

/** About how many characters search results have room for. Really, it depends on their width. */
export const TITLE_LENGTH = 60;
export const DESCRIPTION_LENGTH = 160;

/** What the SEO check looks for, in the order of its filter. */
export const SEO_PROBLEMS = {
	errors: m.pages_that_fail,
	title: m.titles,
	description: m.descriptions,
	links: m.broken_links,
	redirects: m.redirects,
	headings: m.headings,
	readability: m.hard_to_read,
	phrases: m.phrases,
	overlap: m.same_phrases,
	alt: m.missing_alt_texts,
	unlinked: m.not_linked,
	hidden: m.hidden_from_search
};

export type SeoProblemKind = keyof typeof SEO_PROBLEMS;

/** How many pages are opened to check their texts, as that takes much longer than the rest. */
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
	/** Whether its draft has something else than what is live, or isn't live at all. */
	hasChanges?: boolean;
	problems: SeoProblem[];
}

export interface SeoReport extends Paginated<SeoResult> {
	/** How many have each kind of problem, whichever one is asked for. */
	counts: Record<SeoProblemKind, number>;
	/**
	 * How many of the pages were opened so far, while there is more to find out. Once all of them were,
	 * only Google is still missing. Undefined when everything is checked.
	 */
	progress?: { opened: number; pages: number };
	/** How many pages can't be opened to check their texts, though they should be. */
	unopened: number;
	/** Why Google couldn't be asked which pages compete, if it should have been. */
	googleProblem?: string;
}

export const listSeoSchema = v.object({
	page: listSchema.entries.page,
	/** Leaves out what doesn't have this problem. */
	problem: v.optional(v.picklist(Object.keys(SEO_PROBLEMS) as SeoProblemKind[])),
	/** Checks the site as if every saved draft were published, instead of what is live. */
	drafts: v.optional(v.boolean())
});

export const checkMoreSeoSchema = v.pick(listSeoSchema, ['drafts']);

export type SeoQuery = v.InferOutput<typeof listSeoSchema>;

/** Reads an address like `?version=drafts&problem=links&page=2`. */
export function readSeoQuery(url: { searchParams: Pick<URLSearchParams, 'get'> }): SeoQuery {
	const page = Number(url.searchParams.get('page'));
	const problem = url.searchParams.get('problem');
	return {
		page: v.is(listSeoSchema.entries.page, page) ? page : 1,
		...(v.is(listSeoSchema.entries.problem, problem) ? { problem } : {}),
		...(url.searchParams.get('version') === 'drafts' ? { drafts: true } : {})
	};
}

/** The opposite: what goes after the path in an address. */
export function writeSeoQuery({ page, problem, drafts }: SeoQuery): string {
	const params = [
		drafts ? 'version=drafts' : '',
		problem ? `problem=${problem}` : '',
		page > 1 ? `page=${page}` : ''
	];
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
	return nameFirst(names.slice(0, most), names.length);
}

/**
 * The same for all but one of them. Empty if there are no others. It only looks at the first ones, as
 * thousands of pages can have the same text, and each of them asks for the others.
 */
export function nameOthers(names: ReadonlySet<string>, own: string, most = 3): string {
	const first: string[] = [];
	for (const name of names) {
		if (first.length === most) break;
		if (name !== own) first.push(name);
	}
	return nameFirst(first, names.size - (names.has(own) ? 1 : 0));
}

function nameFirst(first: string[], total: number): string {
	const more = total - first.length;
	return first.join(', ') + (more > 0 ? ` ${m.and_more({ count: more })}` : '');
}
