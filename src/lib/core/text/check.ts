import type { SearchFocus } from '../search-focus.js';
import type { TextFinding } from './findings.js';
import type { Language } from './language.js';
import { readPageText } from './page-text.js';
import {
	findPhraseProblems,
	findPlacements,
	type PageHeadText,
	type Placement
} from './phrases.js';
import { findReadabilityProblems } from './readability.js';
import { countWords } from './words.js';

export interface TextCheck {
	words: number;
	readability: TextFinding[];
	phrases: TextFinding[];
	/** Where the main phrase is. Empty without one. */
	placements: Placement[];
}

/** Checks the text of a page, from its HTML. There is no score: these are only hints. */
export function checkText(
	html: string,
	head: PageHeadText,
	focus: SearchFocus,
	language: Language
): TextCheck {
	const text = readPageText(html);
	return {
		words: text.parts.reduce(
			(sum, part) => sum + (part.kind === 'media' ? 0 : countWords(part.text)),
			0
		),
		readability: findReadabilityProblems(text, language),
		phrases: findPhraseProblems(text, head, focus, language),
		placements: findPlacements(text, head, focus, language)
	};
}
