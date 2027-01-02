import { m } from '../../paraglide/messages.js';
import type { Intent, SearchFocus } from '../search-focus.js';
import type { TextFinding } from './findings.js';
import type { Language } from './language.js';
import type { PageText, TextPart } from './page-text.js';
import { countWords, findWords } from './words.js';

/** What search results show for a page. */
export interface PageHeadText {
	title: string;
	description: string;
	path: string;
}

/** Whether the main phrase is in a part of the page. */
export interface Placement {
	place: string;
	found: boolean;
	/** Whether it is worth a hint if the phrase isn't there. It never has to be everywhere. */
	matters: boolean;
}

/** How many words between those of a phrase are fine, as in `cakes for a big wedding`. */
const MAX_BETWEEN = 2;
/** The start of a text, in words. */
const INTRO = 100;
/** This many times within so many words is more than anyone would write for people. */
const CROWD = 5;
const CROWD_WORDS = 80;
const MAX_IN_SENTENCE = 2;
const MIN_REPEATED_ALTS = 3;
/** Fewer words hardly answer what people came for. */
const MIN_WORDS: Record<Intent | '', number> = {
	learn: 300,
	compare: 300,
	act: 100,
	find: 0,
	'': 100
};

interface Match {
	/** The words that it goes from and to. */
	from: number;
	to: number;
}

function getStems(language: Language, phrase: string): Set<string> {
	const words = findWords(phrase).map(({ text }) => text);
	const telling = words.filter((word) => !language.isFiller(word));
	return new Set((telling.length ? telling : words).map(language.toStem));
}

/** The same for phrases that only differ in the order and forms of their words. Works in any language. */
export function getPhraseKey(phrase: string, language?: Language): string {
	const stems = language
		? getStems(language, phrase)
		: new Set(findWords(phrase).map(({ text }) => text.toLowerCase()));
	return [...stems].sort().join(' ');
}

/** Where the words of a phrase are close together, in any order and form. */
function findPhrase(language: Language, phrase: string, text: string): Match[] {
	const wanted = getStems(language, phrase);
	const words = findWords(text).map((word) => language.toStem(word.text));
	const longest = Math.max(countWords(phrase), wanted.size) + MAX_BETWEEN;
	const matches: Match[] = [];
	if (!wanted.size) return matches;

	for (let from = 0; from < words.length; from++) {
		const missing = new Set(wanted);
		if (!missing.delete(words[from] ?? '')) continue;
		let to = from;
		while (missing.size && to + 1 < Math.min(words.length, from + longest)) {
			missing.delete(words[++to] ?? '');
		}
		if (missing.size) continue;
		matches.push({ from, to });
		from = to;
	}
	return matches;
}

/** Whether all words of a phrase are in a short text, such as a title, wherever they are in it. */
function hasPhrase(language: Language, phrase: string, text: string): boolean {
	const wanted = getStems(language, phrase);
	const stems = new Set(findWords(text).map((word) => language.toStem(word.text)));
	return wanted.size > 0 && [...wanted].every((stem) => stems.has(stem));
}

const isText = (part: PageText['parts'][number]): part is TextPart => part.kind !== 'media';

function toReadable(path: string): string {
	try {
		return decodeURI(path).replace(/[-_/]+/g, ' ');
	} catch {
		return path;
	}
}

/** Where the main phrase is. Empty if there is none. */
export function findPlacements(
	{ parts, alts }: PageText,
	{ title, description, path }: PageHeadText,
	{ phrase }: SearchFocus,
	language: Language
): Placement[] {
	if (!getStems(language, phrase).size) return [];
	const texts = parts.filter(isText);
	const headings = texts.filter(({ kind }) => kind === 'heading');
	const body = texts
		.filter(({ kind }) => kind !== 'heading')
		.flatMap(({ text }) => language.splitSentences(text));
	const intro: string[] = [];
	let words = 0;
	for (const sentence of body) {
		if (words >= INTRO) break;
		intro.push(sentence);
		words += countWords(sentence);
	}

	const isIn = (text: string) => hasPhrase(language, phrase, text);
	const isWithin = (text: string) => findPhrase(language, phrase, text).length > 0;
	return [
		{ place: m.place_title(), found: isIn(title), matters: true },
		{ place: m.place_description(), found: isIn(description), matters: true },
		// Changing an address has a price, so it isn't worth it for this alone.
		...(path === '/'
			? []
			: [{ place: m.place_address(), found: isIn(toReadable(path)), matters: false }]),
		{ place: m.place_headings(), found: headings.some(({ text }) => isIn(text)), matters: true },
		{ place: m.place_start(), found: intro.some(isWithin), matters: true },
		...(body.length > intro.length
			? [
					{
						place: m.place_rest(),
						found: body.slice(intro.length).some(isWithin),
						matters: false
					}
				]
			: []),
		// They should say what an image shows, whether that is the phrase or not.
		...(alts.length ? [{ place: m.place_alts(), found: alts.some(isIn), matters: false }] : [])
	];
}

/** The places without the main phrase in one line, for lists. */
export function describeMissing(phrase: string, placements: Placement[]): string | undefined {
	const missing = placements.filter(({ found, matters }) => matters && !found);
	const places = missing.map(({ place }) => place);
	const last = places.pop();
	if (last === undefined) return;
	return m.phrase_isnt_in({
		phrase,
		places: places.length ? `${places.join(', ')}${m.or()}${last}` : last
	});
}

/** What is wrong with how a page uses the phrases that it should be found for. */
export function findPhraseProblems(
	{ parts, alts }: PageText,
	{ title, description }: PageHeadText,
	{ phrase, more, intent }: SearchFocus,
	language: Language
): TextFinding[] {
	if (!phrase && !more.length && !intent) return [];
	const texts = parts.filter(isText);
	const words = texts.reduce((sum, { text }) => sum + countWords(text), 0);
	const sentences = texts.flatMap(({ kind, text }) =>
		kind === 'heading' ? [text] : language.splitSentences(text)
	);
	const all = [title, description, ...sentences];
	const problems: TextFinding[] = [];
	const report = (text: string, excerpts: string[] = []) => problems.push({ text, excerpts });

	if (words < MIN_WORDS[intent]) {
		report(m.only_words({ count: words }));
	}
	const unused = more.filter((other) => !all.some((text) => hasPhrase(language, other, text)));
	if (unused.length) {
		report(m.not_used_yet({ phrases: unused.map((text) => m.quoted({ text })).join(', ') }));
	}

	for (const each of new Set([phrase, ...more].filter(Boolean))) {
		const crowded = findCrowded(sentences, each, language);
		if (crowded.length) report(m.is_repeated_so_often_that_it_reads({ each }), crowded);
		if (findPhrase(language, each, title).length > 1) {
			report(m.the_title_has_more_than_once({ each }));
		}
		if (findPhrase(language, each, description).length > MAX_IN_SENTENCE) {
			report(m.the_description_repeats({ each }));
		}
		const repeated = alts.filter((alt) => hasPhrase(language, each, alt)).length;
		if (repeated >= MIN_REPEATED_ALTS && repeated > alts.length / 2) {
			report(m.of_alt_texts_have_they_should_say({ repeated, count: alts.length, each }));
		}
	}
	return problems;
}

/** The sentences where a phrase is too close to the last time. */
function findCrowded(sentences: string[], phrase: string, language: Language): string[] {
	const uses: { at: number; sentence: string }[] = [];
	const crowded = new Set<string>();
	let before = 0;
	for (const sentence of sentences) {
		const matches = findPhrase(language, phrase, sentence);
		if (matches.length > MAX_IN_SENTENCE) crowded.add(sentence);
		for (const { from } of matches) uses.push({ at: before + from, sentence });
		before += countWords(sentence);
	}
	for (const [index, { at }] of uses.entries()) {
		const group = uses.slice(index, index + CROWD);
		const last = group.at(-1);
		if (group.length < CROWD || !last || last.at - at > CROWD_WORDS) continue;
		for (const { sentence } of group) crowded.add(sentence);
	}
	// In the order of the text.
	return [...new Set(sentences.filter((sentence) => crowded.has(sentence)))];
}
