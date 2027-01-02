import { describe, expect, it } from 'vitest';
import { readAcceptedLanguage } from './language.js';

describe('readAcceptedLanguage', () => {
	it.each([
		['pl', 'pl'],
		['pl-PL,pl;q=0.9,en-US;q=0.8', 'pl'],
		['de-DE,de;q=0.9,pl;q=0.5,en;q=0.7', 'en'],
		['en;q=0.5, pl', 'pl'],
		['pl;q=0,en;q=0.1', 'en']
	])('reads %s as %s', (header, language) => {
		expect(readAcceptedLanguage(header)).toBe(language);
	});

	it.each([null, '', '*', 'de', ';;,'])('finds nothing in %s', (header) => {
		expect(readAcceptedLanguage(header)).toBeUndefined();
	});
});
