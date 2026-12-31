/*
 * Reads HTML that Svelte or a browser wrote, so it is always well-formed. Not for HTML from elsewhere.
 */

/** The rest of a tag. Classes can have a `>` in them, so it doesn't always end at the first one. */
export const ATTRIBUTES = String.raw`(?:\s(?:"[^"]*"|'[^']*'|[^'">])*)?`;
const NOT_SHOWN = new RegExp(
	String.raw`<!--[\s\S]*?-->|<(script|style|template|noscript)${ATTRIBUTES}>[\s\S]*?</\1>`,
	'gi'
);
const MAIN = new RegExp(String.raw`<main${ATTRIBUTES}>([\s\S]*)</main>`, 'i');
const ENTITIES: Record<string, string> = {
	'&lt;': '<',
	'&gt;': '>',
	'&quot;': '"',
	'&#39;': "'",
	'&nbsp;': ' ',
	'&amp;': '&'
};

/** Leaves out comments, scripts and the like. */
export const removeHidden = (html: string): string => html.replace(NOT_SHOWN, '');

/** What is in the `<main>` of a page. Undefined if it has none. */
export const findMain = (html: string): string | undefined => MAIN.exec(html)?.[1];

export const decodeEntities = (text: string): string =>
	text.replace(/&(?:lt|gt|quot|#39|nbsp|amp);/g, (entity) => ENTITIES[entity] ?? entity);

export const collapseSpace = (text: string): string => text.replace(/\s+/g, ' ').trim();
