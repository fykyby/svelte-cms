import { count, type TextFinding } from './findings.js';
import type { Language } from './language.js';
import type { PageText, TextPart } from './page-text.js';
import { countWords } from './words.js';

/** Longer ones are hard to follow, or to find something in. In words. */
const MAX_SENTENCE = 25;
const MAX_PARAGRAPH = 150;
const MAX_SECTION = 300;
const MAX_WITHOUT_MEDIA = 500;
/** In a shorter passage, a single long word would decide how hard it is. */
const MIN_HARD_PASSAGE = 30;
/** A sentence that names this many things, each in a few words, could be a list. */
const MIN_SERIES = 5;
const MAX_NAME = 4;

/** What makes a text hard to read. These are only hints: a good text can have some of them. */
export function findReadabilityProblems({ parts }: PageText, language: Language): TextFinding[] {
	const passages = parts.filter(
		(part): part is TextPart => part.kind === 'text' || part.kind === 'item'
	);
	const sentences = passages.flatMap(({ text }) => language.splitSentences(text));
	const long = sentences.filter((sentence) => countWords(sentence) > MAX_SENTENCE);
	const paragraphs = passages.flatMap(({ text }) =>
		countWords(text) > MAX_PARAGRAPH ? [text] : []
	);
	const hard = passages.flatMap(({ text }) =>
		countWords(text) >= MIN_HARD_PASSAGE && language.isHard(text) ? [text] : []
	);
	const series = sentences.filter(isSeries);
	const sections = findLongRuns(parts, 'heading', MAX_SECTION);
	const plain = findLongRuns(parts, 'media', MAX_WITHOUT_MEDIA);

	const report = (excerpts: string[], text: string): TextFinding[] =>
		excerpts.length ? [{ text, excerpts: [...new Set(excerpts)] }] : [];
	return [
		...report(long, `${count(long.length, 'sentence')} with more than ${MAX_SENTENCE} words`),
		...report(
			paragraphs,
			`${count(paragraphs.length, 'paragraph')} with more than ${MAX_PARAGRAPH} words`
		),
		...report(
			hard,
			`${count(hard.length, 'passage')} with many long words. Simpler ones are easier to read`
		),
		...report(
			sections,
			`${count(sections.length, 'section')} with more than ${MAX_SECTION} words. Subheadings help to find something in ${sections.length === 1 ? 'it' : 'them'}`
		),
		...report(
			series,
			`${count(series.length, 'sentence')} that could be ${series.length === 1 ? 'a list' : 'lists'}`
		),
		...report(
			plain,
			`More than ${MAX_WITHOUT_MEDIA} words in a row without a list, table or image. One may help, if it fits`
		)
	];
}

function isSeries(sentence: string): boolean {
	const names = sentence.split(/[,;]\s+/);
	// The first one has the start of the sentence with it.
	return names.length >= MIN_SERIES && names.slice(1).every((name) => countWords(name) <= MAX_NAME);
}

/** Where a run of text that nothing of a kind interrupts gets too long: the first text of each. */
function findLongRuns(
	parts: PageText['parts'],
	interruptedBy: 'heading' | 'media',
	limit: number
): string[] {
	const found: string[] = [];
	let first: string | undefined;
	let words = 0;
	const finish = () => {
		if (first !== undefined && words > limit) found.push(first);
		first = undefined;
		words = 0;
	};
	for (const part of parts) {
		if (part.kind === interruptedBy) finish();
		// The heading of a section says best where it is.
		if (part.kind === 'media' || (part.kind === 'heading' && interruptedBy === 'media')) continue;
		first ??= part.text;
		if (part.kind !== 'heading') words += countWords(part.text);
	}
	finish();
	return found;
}
