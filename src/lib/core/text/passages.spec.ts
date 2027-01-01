import { describe, expect, it } from 'vitest';
import { hasPassage } from './passages.js';

describe('hasPassage', () => {
	it('finds text in fields and lists, whatever its spaces are', () => {
		const values = { title: 'Bread', size: 3, cards: [{ text: 'We bake.\nEvery  day.' }] };
		expect(hasPassage(values, 'We bake. Every day.')).toBe(true);
		expect(hasPassage(values, 'Bread We bake.')).toBe(false);
		expect(hasPassage(values, ' ')).toBe(false);
		expect(hasPassage(undefined, 'Bread')).toBe(false);
	});

	it('finds sentences in rich text across marks, but not across paragraphs', () => {
		const text = (text: string) => ({ type: 'text', text, marks: [] });
		const values = {
			body: {
				type: 'doc',
				content: [
					{
						type: 'paragraph',
						content: [text('We '), text('bake'), { type: 'hardBreak' }, text('bread.')]
					},
					{ type: 'paragraph', content: [text('Daily.')] }
				]
			}
		};
		expect(hasPassage(values, 'We bake bread.')).toBe(true);
		expect(hasPassage(values, 'bread. Daily.')).toBe(false);
	});
});
