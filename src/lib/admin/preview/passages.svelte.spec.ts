import { afterEach, describe, expect, it } from 'vitest';
import { findPassages, markPassages } from './passages.js';

const root = document.createElement('div');
const find = (html: string, passage: string) => {
	root.innerHTML = html;
	return (findPassages(root, [passage]).get(passage) ?? []).map(String);
};

afterEach(() => markPassages('cms-passage', []));

describe('findPassages', () => {
	it('finds text across tags and line breaks', () => {
		const html = '<p>First. We <b>bake</b>\n  good&nbsp;bread. Last.</p>';
		expect(find(html, 'We bake good bread.')).toEqual(['We bake\n  good\u00a0bread.']);
	});

	it('finds every time, but only whole words', () => {
		expect(find('<h2>A cat</h2><p>a category, a cat, a cat</p>', 'a cat')).toEqual([
			'a cat',
			'a cat'
		]);
		expect(find('<p>Text</p>', '')).toEqual([]);
	});

	it('marks them without changing the page', () => {
		root.innerHTML = '<p>One two</p>';
		markPassages('cms-passage', findPassages(root, ['two']).get('two') ?? []);
		expect(CSS.highlights.get('cms-passage')?.size).toBe(1);
		expect(root.innerHTML).toBe('<p>One two</p>');
		markPassages('cms-passage', []);
		expect(CSS.highlights.has('cms-passage')).toBe(false);
	});
});
