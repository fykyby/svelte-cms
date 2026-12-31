import { english } from './english.js';

/**
 * What the checks of a text have to know about its language. To add one, write a file like
 * `english.ts` and list it below.
 */
export interface Language {
	splitSentences: (text: string) => string[];
	/** What the forms of a word have in common, such as `bak` for `baking` and `bakes`. */
	toStem: (word: string) => string;
	/** Whether a word says little by itself, like `the`, so that a phrase is found without it. */
	isFiller: (word: string) => boolean;
	/** Whether a passage is hard to read because its words are long or rare. */
	isHard: (passage: string) => boolean;
}

const LANGUAGES: Record<string, Language> = { en: english };

/** Undefined for a language that texts can't be checked in yet. `locale` is that of the config. */
export function findLanguage(locale = 'en'): Language | undefined {
	const code = locale.toLowerCase().split(/[-_]/)[0] ?? '';
	return Object.hasOwn(LANGUAGES, code) ? LANGUAGES[code] : undefined;
}
