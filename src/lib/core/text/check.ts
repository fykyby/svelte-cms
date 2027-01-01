import type { SearchFocus } from '../search-focus.js';
import type { TextFinding } from './findings.js';
import type { Language } from './language.js';
import type { PageText } from './page-text.js';
import {
	findPhraseProblems,
	findPlacements,
	type PageHeadText,
	type Placement
} from './phrases.js';
import { findReadabilityProblems } from './readability.js';
import { countWords } from './words.js';

/** What is checked for an editor: the text of a page as it is saved. */
export interface DraftText {
	title: string;
	description: string;
	text: PageText;
	/** What is wrong with its headings. */
	headings: string[];
}

export interface TextCheck {
	words: number;
	readability: TextFinding[];
	phrases: TextFinding[];
	/** Where the main phrase is. Empty without one. */
	placements: Placement[];
}

/** Checks the text of a page. There is no score: these are only hints. */
export function checkText(
	text: PageText,
	head: PageHeadText,
	focus: SearchFocus,
	language: Language
): TextCheck {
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
