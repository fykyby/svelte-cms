import { afterEach, describe, expect, it } from 'vitest';
import { overwriteGetLocale } from '../paraglide/runtime.js';
import type { Language } from './language.js';
import {
	getFieldLabel,
	getItemLabel,
	getItemNoun,
	getItemsNoun,
	getLabel,
	getOptionLabel,
	toLabel
} from './labels.js';

it.each([
	['title', 'Title'],
	['siteName', 'Site name'],
	['footer-columns', 'Footer columns'],
	['share_image2', 'Share image2']
])('turns %s into a label', (name, label) => {
	expect(toLabel(name)).toBe(label);
});

describe('labels in the language of the admin panel', () => {
	let language: Language = 'en';
	overwriteGetLocale(() => language);
	afterEach(() => (language = 'en'));

	const posts = {
		name: 'posts',
		label: { en: 'Posts', pl: 'Wpisy' },
		itemLabel: { en: 'Post', pl: 'Wpis' }
	};

	it('shows the translation', () => {
		expect([getLabel(posts), getItemLabel(posts), getItemsNoun(posts)]).toEqual([
			'Posts',
			'Post',
			'posts'
		]);
		language = 'pl';
		expect([getLabel(posts), getItemLabel(posts), getItemNoun(posts)]).toEqual([
			'Wpisy',
			'Wpis',
			'wpis'
		]);
	});

	it('needs no translations', () => {
		language = 'pl';
		expect(getLabel({ name: 'posts', label: 'Posts' })).toBe('Posts');
		expect(getFieldLabel('siteName', {})).toBe('Site name');
		expect(getOptionLabel({}, 'two-columns')).toBe('Two columns');
		expect(getItemLabel({})).toBe('Element');
	});

	it('shows the English text in other languages, or else the name', () => {
		language = 'pl';
		expect(getLabel({ name: 'posts', label: { en: 'Articles' } })).toBe('Articles');
		language = 'en';
		expect(getFieldLabel('siteName', { label: { pl: 'Nazwa' } })).toBe('Site name');
		expect(getOptionLabel({ labels: { left: { pl: 'Lewo' } } }, 'left')).toBe('Left');
	});
});
