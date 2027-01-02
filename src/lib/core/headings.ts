import { m } from '../paraglide/messages.js';
import { ATTRIBUTES, collapseSpace, decodeEntities, findMain, removeHidden } from './html.js';
import { nameSome, shorten } from './seo.js';

export interface Heading {
	/** From 1 to 6. */
	level: number;
	text: string;
}

const HEADING = new RegExp(String.raw`<h([1-6])${ATTRIBUTES}>([\s\S]*?)</h\1>`, 'gi');
const TAG = new RegExp(String.raw`</?[a-z][^\s/>]*${ATTRIBUTES}/?>`, 'gi');

const readText = (html: string) => collapseSpace(decodeEntities(html.replace(TAG, ' ')));

/** The headings in HTML that Svelte rendered, in their order. */
function readHeadings(html: string): Heading[] {
	return [...html.matchAll(HEADING)].map(([, level, content = '']) => ({
		level: Number(level),
		text: readText(content)
	}));
}

/** The headings of a whole page. */
export interface PageHeadings {
	all: Heading[];
	/** Those of a header or footer are the same on every page, and not part of its outline. */
	outline: Heading[];
}

export function findHeadings(page: string): PageHeadings {
	const html = removeHidden(page);
	const all = readHeadings(html);
	const main = findMain(html);
	return { all, outline: main === undefined ? all : readHeadings(main) };
}

/** What is wrong with them. */
export function findHeadingProblems({ all, outline }: PageHeadings): string[] {
	const titles = all.filter(({ level }) => level === 1);
	const skipping = outline.flatMap(({ level, text }, index) => {
		const before = outline[index - 1]?.level;
		return before !== undefined && level > before + 1
			? [m.h_after_h({ quote: quote(text), level, before })]
			: [];
	});
	return [
		...(titles.length ? [] : [m.no_main_heading_h1()]),
		...(titles.length > 1
			? [
					m.main_headings_h1({
						count: titles.length,
						names: nameSome(titles.map(({ text }) => quote(text)))
					})
				]
			: []),
		...(skipping.length ? [m.headings_that_skip_a_level({ names: nameSome(skipping) })] : [])
	];
}

const quote = (text: string) =>
	text ? m.quoted({ text: shorten(text, 60) }) : m.one_without_text();
