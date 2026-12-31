import { ATTRIBUTES, collapseSpace, decodeEntities, findMain, removeHidden } from '../html.js';

/** A piece of text between two tags that start a new line. */
export interface TextPart {
	kind: 'heading' | 'text' | 'item' | 'cell';
	text: string;
}

/** Where something else than text is, such as an image or the start of a list. */
export interface MediaPart {
	kind: 'media';
}

/** What visitors read on a page, apart from its header, footer and menus. */
export interface PageText {
	parts: (TextPart | MediaPart)[];
	/** The alt texts of its images, without those that are empty. */
	alts: string[];
}

/** Gives an element that isn't part of the page this attribute, to leave it out. */
export const IGNORED = 'data-cms-ignore';

const TAG = new RegExp(String.raw`<(/?)([a-z][^\s/>]*)(${ATTRIBUTES})/?>`, 'gi');
const INLINE = new Set(
	`a abbr b bdi bdo cite code data del dfn em font i ins kbd label mark q s samp small span strong sub
	sup time u var wbr`.split(/\s+/)
);
const EMPTY = new Set(
	'area base br col embed hr img input link meta source track wbr'.split(/\s+/)
);
const SKIPPED = new Set(
	'head nav footer button select textarea form svg video audio iframe object canvas dialog'.split(
		/\s+/
	)
);
const MEDIA = new Set('img video audio iframe object canvas table ul ol dl'.split(/\s+/));

const isHidden = (attributes: string) =>
	/\saria-hidden="true"/.test(attributes) ||
	new RegExp(String.raw`\s(?:hidden|${IGNORED})(?![\w-])`).test(
		attributes.replace(/"[^"]*"/g, '""')
	);

function getKind(open: { name: string }[]): TextPart['kind'] {
	for (const { name } of open.toReversed()) {
		if (/^h[1-6]$/.test(name)) return 'heading';
		if (name === 'li' || name === 'dd' || name === 'dt') return 'item';
		if (name === 'td' || name === 'th') return 'cell';
	}
	return 'text';
}

/** Reads the HTML of a page, or of a part of one. */
export function readPageText(page: string): PageText {
	const whole = removeHidden(page);
	const html = findMain(whole) ?? whole;
	const parts: PageText['parts'] = [];
	const alts: string[] = [];
	const open: { name: string; isSkipped: boolean }[] = [];
	let text = '';
	let end = 0;

	const isSkipping = () => open.at(-1)?.isSkipped ?? false;
	const finish = () => {
		const content = collapseSpace(decodeEntities(text));
		if (content) parts.push({ kind: getKind(open), text: content });
		text = '';
	};

	for (const match of html.matchAll(TAG)) {
		const [tag, slash, tagName = '', attributes = ''] = match;
		const name = tagName.toLowerCase();
		if (!isSkipping()) text += html.slice(end, match.index);
		end = match.index + tag.length;

		if (slash) {
			const index = open.findLastIndex((element) => element.name === name);
			if (index < 0) continue;
			if (!INLINE.has(name) && !isSkipping()) finish();
			open.length = index;
			continue;
		}
		if (isSkipping()) {
			if (!EMPTY.has(name) && !attributes.endsWith('/')) open.push({ name, isSkipped: true });
			continue;
		}
		if (name === 'br') text += ' ';
		else if (!INLINE.has(name)) finish();

		const isLeftOut = isHidden(attributes);
		if (MEDIA.has(name) && !isLeftOut) parts.push({ kind: 'media' });
		if (name === 'img' && !isLeftOut) {
			const alt = collapseSpace(decodeEntities(/\salt="([^"]*)"/.exec(attributes)?.[1] ?? ''));
			if (alt) alts.push(alt);
		}
		if (!EMPTY.has(name)) open.push({ name, isSkipped: isLeftOut || SKIPPED.has(name) });
	}
	text += html.slice(end);
	finish();
	return { parts, alts };
}
