import { afterEach, describe, expect, it } from 'vitest';
import { findPassage, showPassage } from './passages.js';

const root = document.createElement('div');
document.body.append(root);
const find = (html: string, passage: string) => {
	root.innerHTML = html;
	return findPassage(root, passage)?.toString();
};

afterEach(() => root.replaceChildren());

describe('findPassage', () => {
	it('finds text across tags and line breaks', () => {
		const html = '<p>First. We <b>bake</b>\n  good&nbsp;bread. Last.</p>';
		expect(find(html, 'We bake good bread.')).toBe('We bake\n  good\u00a0bread.');
	});

	it('finds only whole words', () => {
		expect(find('<p>a category, a cat</p>', 'a cat')).toBe('a cat');
		expect(find('<p>a category</p>', 'a cat')).toBeUndefined();
		expect(find('<p>Text</p>', '')).toBeUndefined();
	});
});

describe('showPassage', () => {
	it('selects it in the input that has it', () => {
		root.innerHTML = '<input value="Other"><textarea>One (or)\ntwo. Three.</textarea>';
		expect(showPassage(root, 'One (or) two.')).toBe(true);
		const textarea = root.querySelector('textarea');
		expect(document.activeElement).toBe(textarea);
		expect([textarea?.selectionStart, textarea?.selectionEnd]).toEqual([0, 13]);
		expect(showPassage(root, 'Four')).toBe(false);
	});

	it('marks it in rich text without changing that', () => {
		const html = '<div contenteditable="true"><p>One two</p></div>';
		root.innerHTML = html;
		expect(showPassage(root, 'two')).toBe(true);
		expect(CSS.highlights.get('cms-passage')?.size).toBe(1);
		expect(root.innerHTML).toBe(html);
		expect(showPassage(root, 'three')).toBe(false);
		expect(CSS.highlights.has('cms-passage')).toBe(false);
	});

	it('leaves out what is folded', () => {
		root.innerHTML = '<div hidden><input value="Folded"></div>';
		expect(showPassage(root, 'Folded')).toBe(false);
	});
});
