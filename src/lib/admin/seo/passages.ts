/*
 * Finds passages of a page in the form that they were typed in. In rich text, it marks them with
 * highlights of the browser, which don't change the text itself.
 */

/** The name in `styles.css`. */
const MARK = 'cms-passage';

interface Letter {
	node: Text;
	offset: number;
	/** Whether a word could start here. */
	isStart: boolean;
}

const IS_LETTER = /[\p{L}\p{N}]/u;

/** All text of an element without its spaces, as these differ between HTML and what was read from it. */
function readLetters(root: Node): { text: string; letters: Letter[] } {
	const letters: Letter[] = [];
	let text = '';
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const { data } = node as Text;
		let isStart = true;
		for (let offset = 0; offset < data.length; offset++) {
			const letter = data.charAt(offset);
			if (/\s/.test(letter)) {
				isStart = true;
				continue;
			}
			letters.push({ node: node as Text, offset, isStart: isStart || !IS_LETTER.test(letter) });
			text += letter;
			isStart = !IS_LETTER.test(letter);
		}
	}
	return { text, letters };
}

/** Where a passage is in an element for the first time. Undefined if it isn't there. */
export function findPassage(root: Node, passage: string): Range | undefined {
	const { text, letters } = readLetters(root);
	const wanted = passage.replace(/\s+/g, '');
	let index = wanted ? text.indexOf(wanted) : -1;
	for (; index >= 0; index = text.indexOf(wanted, index + 1)) {
		const first = letters[index];
		const last = letters[index + wanted.length - 1];
		const next = letters[index + wanted.length];
		const isWhole = first?.isStart && (!next || next.isStart || next.node !== last?.node);
		if (!first || !last || !isWhole) continue;
		const range = document.createRange();
		range.setStart(first.node, first.offset);
		range.setEnd(last.node, last.offset + 1);
		return range;
	}
}

/** Replaces what was marked. Older browsers have no highlights, and show none. */
export function markPassage(range: Range | undefined): void {
	if (!('highlights' in CSS)) return;
	if (range) CSS.highlights.set(MARK, new Highlight(range));
	else CSS.highlights.delete(MARK);
}

/** Selects a passage in an input. */
function selectIn(input: HTMLInputElement | HTMLTextAreaElement, passage: string): boolean {
	const words = passage.split(/\s+/).filter(Boolean);
	const pattern = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
	const match = pattern ? new RegExp(pattern).exec(input.value) : null;
	if (!match) return false;
	input.focus({ preventScroll: true });
	input.setSelectionRange(match.index, match.index + match[0].length);
	return true;
}

/** Scrolls to a passage in a form, and selects or marks it. Returns whether it is there. */
export function showPassage(form: HTMLElement, passage: string): boolean {
	markPassage(undefined);
	const fields = form.querySelectorAll<HTMLElement>(
		'input[type="text"], input:not([type]), textarea, [contenteditable="true"]'
	);
	for (const field of fields) {
		// What is folded can't be shown yet.
		if (!field.getClientRects().length) continue;
		if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
			if (!selectIn(field, passage)) continue;
			scrollTo(field);
			return true;
		}
		const range = findPassage(field, passage);
		if (!range) continue;
		markPassage(range);
		scrollTo(range.startContainer.parentElement ?? field);
		return true;
	}
	return false;
}

function scrollTo(element: HTMLElement): void {
	const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
	element.scrollIntoView({ block: 'center', behavior: isCalm ? 'auto' : 'smooth' });
}
