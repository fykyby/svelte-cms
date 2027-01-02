import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json' with { type: 'json' };
import pl from '../../../messages/pl.json' with { type: 'json' };
import { m } from '../paraglide/messages.js';

type Message = string | { match: Record<string, string> }[];
type Messages = Record<string, Message>;

const toMessages = (file: Record<string, unknown>) =>
	Object.fromEntries(Object.entries(file).filter(([key]) => key !== '$schema')) as Messages;
const english = toMessages(en);
/** Add those of a new language here. */
const others = Object.entries({ pl: toMessages(pl) });

const toTexts = (message: Message | undefined): string[] =>
	typeof message === 'string'
		? [message]
		: (message ?? []).flatMap(({ match }) => Object.values(match));

/** The forms that a language has for numbers, such as `one`, `few` and `many`. */
const findForms = (message: Message | undefined): string[] =>
	typeof message === 'string'
		? []
		: (message ?? []).flatMap(({ match }) =>
				Object.keys(match).flatMap((key) => key.split('=')[1] ?? [])
			);

// Types already check that what shows a message passes everything that any language needs.
describe.each(others)('messages in %s', (locale, messages) => {
	it('has the same ones as English', () => {
		expect(Object.keys(messages).sort()).toEqual(Object.keys(english).sort());
	});

	it('leaves none empty', () => {
		const empty = Object.keys(messages).filter((key) =>
			toTexts(messages[key]).some((text) => !text.trim())
		);
		expect(empty).toEqual([]);
	});

	it('has the same special parts between backticks', () => {
		const count = (message: Message | undefined) =>
			toTexts(message).map((text) => text.split('`').length)[0];
		expect(
			Object.keys(messages).filter((key) => count(messages[key]) !== count(english[key]))
		).toEqual([]);
	});

	// Paraglide shows the key instead of a form that is missing, and doesn't fall back to `other`.
	it('has a text for every form of a number', () => {
		const forms = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
		const incomplete = Object.keys(messages).filter((key) => {
			const found = findForms(messages[key]);
			return found.length > 0 && !forms.every((form) => found.includes(form));
		});
		expect(incomplete).toEqual([]);
	});
});

it('shows the right form of a number', () => {
	const show = (locale: 'en' | 'pl') =>
		[0, 1, 2, 5, 22].map((count) =>
			m.cache_entries({ count, size: '1 KB', max: '2 KB' }, { locale }).replace(/,.*/, '')
		);
	expect(show('en')).toEqual(['0 entries', '1 entry', '2 entries', '5 entries', '22 entries']);
	expect(show('pl')).toEqual(['0 wpisów', '1 wpis', '2 wpisy', '5 wpisów', '22 wpisy']);
});
