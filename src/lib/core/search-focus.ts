import * as v from 'valibot';

/** What people want who search for something. It decides how much text a page should have. */
export const INTENTS = {
	learn: 'Learn about something',
	compare: 'Compare options',
	act: 'Buy, book or sign up',
	find: 'Find this site'
};

export type Intent = keyof typeof INTENTS;

/** What a page should be found for. Only the checks of its text use it: search engines never see it. */
export interface SearchFocus {
	/** The main phrase. */
	phrase: string;
	/** Others that go with it. */
	more: string[];
	/** Empty if nobody chose one. */
	intent: Intent | '';
}

export const NO_FOCUS: SearchFocus = { phrase: '', more: [], intent: '' };

export const MAX_PHRASE_LENGTH = 100;
const MAX_PHRASES = 20;

/** A page or an item. The page of a collection has none, as each of its items has its own. */
export const focusTargetSchema = v.object({
	kind: v.picklist(['page', 'item']),
	id: v.pipe(v.string(), v.uuid())
});

export type FocusTarget = v.InferOutput<typeof focusTargetSchema>;

const phrase = v.pipe(
	v.string(),
	v.trim(),
	v.maxLength(MAX_PHRASE_LENGTH, `Use at most ${MAX_PHRASE_LENGTH} characters`)
);

export const saveFocusSchema = v.object({
	...focusTargetSchema.entries,
	phrase: v.optional(phrase, ''),
	/** JSON, as a form field is text. */
	more: v.pipe(
		v.string(),
		v.parseJson(),
		v.array(v.pipe(phrase, v.nonEmpty())),
		v.maxLength(MAX_PHRASES, `Use at most ${MAX_PHRASES} phrases`)
	),
	intent: v.optional(v.picklist(['', ...(Object.keys(INTENTS) as Intent[])]), '')
});
