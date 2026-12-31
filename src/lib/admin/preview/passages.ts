/*
 * Marks passages of the page that is previewed. Uses highlights of the browser, which don't change the
 * page itself, so its components never notice.
 */

/** The names in `styles.css`. */
export type Mark = 'cms-passage' | 'cms-chosen-passage';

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

/** Where some passages are in an element, by passage. Each can be there several times, or not at all. */
export function findPassages(root: Node, passages: string[]): Map<string, Range[]> {
	const { text, letters } = readLetters(root);
	return new Map(
		passages.map((passage) => {
			const wanted = passage.replace(/\s+/g, '');
			const ranges: Range[] = [];
			let index = wanted ? text.indexOf(wanted) : -1;
			while (index >= 0) {
				const first = letters[index];
				const last = letters[index + wanted.length - 1];
				const next = letters[index + wanted.length];
				const isWhole = first?.isStart && (!next || next.isStart || next.node !== last?.node);
				if (first && last && isWhole) {
					const range = document.createRange();
					range.setStart(first.node, first.offset);
					range.setEnd(last.node, last.offset + 1);
					ranges.push(range);
				}
				index = text.indexOf(wanted, index + (isWhole ? wanted.length : 1));
			}
			return [passage, ranges];
		})
	);
}

/** Replaces what a mark was on. Older browsers have no highlights, and show none. */
export function markPassages(mark: Mark, ranges: Range[]): void {
	if (!('highlights' in CSS)) return;
	if (ranges.length) CSS.highlights.set(mark, new Highlight(...ranges));
	else CSS.highlights.delete(mark);
}

/** Scrolls a passage to the upper part of the window, as the check covers the lower one on phones. */
export function scrollToPassage(range: Range | undefined): void {
	if (!range) return;
	const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
	window.scrollBy({
		top: range.getBoundingClientRect().top - window.innerHeight / 5,
		behavior: isCalm ? 'auto' : 'smooth'
	});
}
