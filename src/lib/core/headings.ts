import { nameSome, shorten } from './seo.js';

export interface Heading {
	/** From 1 to 6. */
	level: number;
	text: string;
}

/** The rest of a tag. Classes can have a `>` in them, so it doesn't always end at the first one. */
const ATTRIBUTES = String.raw`(?:\s(?:"[^"]*"|'[^']*'|[^'">])*)?`;
const NOT_SHOWN = new RegExp(
	String.raw`<!--[\s\S]*?-->|<(script|style|template|noscript)${ATTRIBUTES}>[\s\S]*?</\1>`,
	'gi'
);
const MAIN = new RegExp(String.raw`<main${ATTRIBUTES}>([\s\S]*)</main>`, 'i');
const HEADING = new RegExp(String.raw`<h([1-6])${ATTRIBUTES}>([\s\S]*?)</h\1>`, 'gi');
const TAG = new RegExp(String.raw`</?[a-z][^\s/>]*${ATTRIBUTES}/?>`, 'gi');
const ENTITIES: Record<string, string> = {
	'&lt;': '<',
	'&gt;': '>',
	'&quot;': '"',
	'&#39;': "'",
	'&nbsp;': ' ',
	'&amp;': '&'
};

const readText = (html: string) =>
	html
		.replace(TAG, ' ')
		.replace(/&(?:lt|gt|quot|#39|nbsp|amp);/g, (entity) => ENTITIES[entity] ?? entity)
		.replace(/\s+/g, ' ')
		.trim();

/** The headings in HTML that Svelte rendered, in their order. */
function findHeadings(html: string): Heading[] {
	return [...html.matchAll(HEADING)].map(([, level, content = '']) => ({
		level: Number(level),
		text: readText(content)
	}));
}

/** What is wrong with the headings of a whole page. */
export function findHeadingProblems(page: string): string[] {
	const html = page.replace(NOT_SHOWN, '');
	const all = findHeadings(html);
	// Those of a header or footer are the same on every page, and not part of its outline.
	const main = MAIN.exec(html)?.[1];
	const outline = main === undefined ? all : findHeadings(main);

	const titles = all.filter(({ level }) => level === 1);
	const skipping = outline.flatMap(({ level, text }, index) => {
		const before = outline[index - 1]?.level;
		return before !== undefined && level > before + 1
			? [`${quote(text)} (H${level} after H${before})`]
			: [];
	});
	return [
		...(titles.length ? [] : ['No main heading (H1)']),
		...(titles.length > 1
			? [`${titles.length} main headings (H1): ${nameSome(titles.map(({ text }) => quote(text)))}`]
			: []),
		...(skipping.length ? [`Headings that skip a level: ${nameSome(skipping)}`] : [])
	];
}

const quote = (text: string) => (text ? `“${shorten(text, 60)}”` : 'one without text');
