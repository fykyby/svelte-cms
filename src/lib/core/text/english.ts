import type { Language } from './language.js';
import { findWords } from './words.js';

const FILLERS = new Set(
	`a an the and or but nor of in on at to for from by with without as is are was were be been it its
	this that these those your our my their his her you we i they he she do does how what`.split(/\s+/)
);

/** Ends of text that look like the end of a sentence, but aren't. */
const ABBREVIATION =
	/(?:^|[\s(])(?:mr|mrs|ms|dr|prof|st|vs|e\.g|i\.e|approx|fig|dept|inc|ltd|co|jr|sr|\p{L})\.\s*$/iu;

const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });

function splitSentences(text: string): string[] {
	const sentences: string[] = [];
	let isOpen = false;
	for (const { segment } of segmenter.segment(text)) {
		if (isOpen) sentences.push((sentences.pop() ?? '') + segment);
		else sentences.push(segment);
		// "I" at the end is the word, not an initial.
		isOpen = ABBREVIATION.test(segment) && !/\bI\.\s*$/.test(segment);
	}
	return sentences.map((sentence) => sentence.trim()).filter(Boolean);
}

const VOWEL = /[aeiouy]/;

/** Only has to be the same for the forms of a word, so it isn't always a word itself. */
function toStem(word: string): string {
	let stem = word.toLowerCase().replaceAll('’', "'").replace(/'s?$/, '').replace(/s'$/, 's');
	if (stem.length <= 3) return stem;

	if (/ies$/.test(stem)) stem = `${stem.slice(0, -3)}y`;
	else if (/(?:ss|sh|ch|x|z)es$/.test(stem)) stem = stem.slice(0, -2);
	else if (/[^su]s$/.test(stem) && !/is$/.test(stem)) stem = stem.slice(0, -1);

	const root = /^(.*[^e])(?:ed|ing)$/.exec(stem)?.[1];
	if (root && root.length >= 3 && VOWEL.test(root)) {
		stem = /([bdgkmnprt])\1$/.test(root) ? root.slice(0, -1) : root;
	}
	return stem.length > 3 ? stem.replace(/e$/, '').replace(/y$/, 'i') : stem.replace(/y$/, 'i');
}

function countSyllables(word: string): number {
	const letters = word.toLowerCase().replace(/[^a-z]/g, '');
	const spoken = letters.replace(/(?:[^laeiouy]e|[^aeiouytd]ed|[^aeiouyscgxz]es)$/, (end) =>
		end.charAt(0)
	);
	return Math.max(1, spoken.match(/[aeiouy]+/g)?.length ?? 1);
}

/** Plain English has about 1.5 syllables in a word, and academic texts have 1.9 or more. */
const HARD_SYLLABLES = 1.9;

/** How many syllables its words have on average. */
export function getSyllables(text: string): number {
	const words = findWords(text);
	return words.reduce((sum, { text }) => sum + countSyllables(text), 0) / (words.length || 1);
}

export const english: Language = {
	splitSentences,
	toStem,
	isFiller: (word) => FILLERS.has(word.toLowerCase()),
	isHard: (passage) => getSyllables(passage) > HARD_SYLLABLES
};
