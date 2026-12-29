import * as v from 'valibot';
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
	array,
	findFieldIssues,
	findMediaIds,
	richText,
	showFields,
	summarize,
	type FieldValues,
	type StoredValues
} from './fields.js';
import type { CmsFile } from './media.js';
import {
	groupLinks,
	isRichText,
	readRichText,
	type RichTextContent,
	type RichTextInline,
	type StoredRichText
} from './rich-text.js';

const ID = '0b9f6f0e-6a53-4b6c-9d0a-0f4b7a3e2c11';
const OTHER = '7c1de0b2-52a4-4f0f-8a55-3d1f6d2f9b22';

const doc = (...content: unknown[]) => ({ type: 'doc', content });
const words = (text: string, ...marks: unknown[]) => ({ type: 'text', text, marks });
const paragraph = (...content: unknown[]) => ({ type: 'paragraph', content });
const image = (id = ID, caption = '') => ({ type: 'image', attrs: { id, caption } });
const link = (href: string) => ({ type: 'link', attrs: { href } });
const list = (...items: unknown[][]) => ({
	type: 'bulletList',
	content: items.map((content) => ({ type: 'listItem', content }))
});

const read = (value: unknown, images = true) => readRichText(value, { images });
const isWhole = (value: unknown, images = true) => isRichText(value, { images });

describe('readRichText', () => {
	it('keeps everything the editor can make', () => {
		const document = doc(
			{ type: 'heading', attrs: { level: 2 }, content: [words('Title')] },
			paragraph(words('Bold', { type: 'bold' }, { type: 'italic' }), { type: 'hardBreak' }),
			list([paragraph(words('One')), list([paragraph(words('Nested'))])]),
			{
				type: 'orderedList',
				attrs: { start: 3 },
				content: [{ type: 'listItem', content: [paragraph()] }]
			},
			{ type: 'blockquote', content: [paragraph(words('Quote', link('/about')))] },
			image(ID, 'A caption')
		);

		expect(read(document)).toEqual(document);
		expect(isWhole(document)).toBe(true);
		// Saving it again must not look like a change.
		expect(JSON.stringify(read(read(document)))).toBe(JSON.stringify(read(document)));
	});

	it('gives an empty document for anything else', () => {
		for (const value of [undefined, null, 'text', [], {}, { type: 'paragraph' }]) {
			expect(read(value)).toEqual(doc());
			expect(isWhole(value)).toBe(false);
		}
	});

	it.each(['javascript:alert(1)', ' javascript:alert(1)', 'data:text/html,x'])(
		'drops a link to "%s", but keeps its text',
		(href) => {
			const document = doc(paragraph(words('Click', link(href))));
			expect(read(document)).toEqual(doc(paragraph(words('Click'))));
			expect(isWhole(document)).toBe(false);
		}
	);

	it('drops what it does not know', () => {
		const known = paragraph(words('Fine'));
		for (const unknown of [
			{ type: 'script' },
			{ type: 'text', text: 'x' },
			null,
			'x',
			image('1')
		]) {
			expect(read(doc(unknown, known))).toEqual(doc(known));
			expect(isWhole(doc(unknown, known))).toBe(false);
		}
		expect(read(doc(paragraph(words('x', { type: 'strike' }))))).toEqual(
			doc(paragraph(words('x')))
		);
	});

	it('drops attributes the editor adds to links', () => {
		const added = { type: 'link', attrs: { href: '/a', target: '_blank', class: null } };
		expect(read(doc(paragraph(words('x', added))))).toEqual(doc(paragraph(words('x', link('/a')))));
	});

	it('only has images if they are allowed', () => {
		expect(read(doc(image()), false)).toEqual(doc());
		expect(isWhole(doc(image()), false)).toBe(false);
	});

	it('leaves out empty paragraphs at the end, lists without items and empty text', () => {
		const saved = doc(paragraph(), paragraph(words('x'), words('')), list(), image(), paragraph());
		expect(read(saved)).toEqual(doc(paragraph(), paragraph(words('x')), image()));
		expect(read(doc({ type: 'paragraph' }))).toEqual(doc());
	});

	it('keeps rows of two or three images, and makes others fit', () => {
		const row = (...content: unknown[]) => ({ type: 'imageRow', content });
		const two = doc(row(image(), image(OTHER, 'Caption')));
		expect(read(two)).toEqual(two);
		expect(isWhole(two)).toBe(true);
		expect(isWhole(two, false)).toBe(false);

		expect(read(doc(row()))).toEqual(doc());
		expect(read(doc(row(image())))).toEqual(doc(image()));
		expect(read(doc(row(image(), paragraph(words('x')))))).toEqual(doc(image()));
		const five = [image(), image(), image(), image(OTHER), image(OTHER)];
		expect(read(doc(row(...five)))).toEqual(doc(row(...five.slice(0, 3)), row(...five.slice(3))));
	});

	it('starts list items with a paragraph, which the editor needs', () => {
		expect(read(doc(list([image()])))).toEqual(doc(list([paragraph(), image()])));
	});
});

describe('richText', () => {
	const fields = { body: richText({ required: true, images: true }) };
	const picture = { src: '/a.webp', srcset: '', width: 2, height: 1, alt: 'A' };
	const file: CmsFile = { url: '/a', name: 'A', type: 'image/webp', size: 9, image: picture };

	it('has other types for what is saved and what is shown', () => {
		expectTypeOf<StoredValues<typeof fields>['body']>().toEqualTypeOf<StoredRichText>();
		expectTypeOf<FieldValues<typeof fields>['body']>().toEqualTypeOf<RichTextContent>();
		expect(v.parse(richText().schema, undefined)).toEqual(doc());
	});

	it('needs text or an image if it is required', () => {
		const issues = (body: unknown) => findFieldIssues(fields, { body }).body;
		expect(issues(doc(paragraph(words('Hi'))))).toBe(undefined);
		expect(issues(doc(image()))).toBe(undefined);
		expect(issues(doc())).toEqual(['This field is required']);
		expect(issues(doc(list([paragraph(words('  '))])))).toEqual(['This field is required']);
	});

	it('says on the field itself if something is not allowed', () => {
		expect(findFieldIssues(fields, { body: doc({ type: 'script' }) })).toHaveProperty('body');
	});

	it('shows images with their attributes, and leaves out deleted ones', () => {
		const body = doc(
			image(ID, 'Caption'),
			image(OTHER),
			{ type: 'blockquote', content: [image(OTHER)] },
			list([paragraph(words('x')), image(OTHER)])
		);
		expect(showFields(fields, { body }, new Map([[ID, file]])).body).toEqual(
			doc(
				{ type: 'image', attrs: { ...picture, caption: 'Caption' } },
				list([paragraph(words('x'))])
			)
		);
	});

	it('shows what is left of a row after an image was deleted', () => {
		const body = doc({ type: 'imageRow', content: [image(OTHER), image(ID, 'Left')] });
		expect(findMediaIds(fields, { body })).toEqual([OTHER, ID]);
		expect(showFields(fields, { body }, new Map([[ID, file]])).body).toEqual(
			doc({ type: 'image', attrs: { ...picture, caption: 'Left' } })
		);
		expect(showFields(fields, { body }, new Map()).body).toEqual(doc());
	});

	it('has its images loaded with the others, also in lists and quotes', () => {
		const nested = doc(image(), {
			type: 'blockquote',
			content: [list([paragraph(), image(OTHER)])]
		});
		expect(findMediaIds(fields, { body: nested })).toEqual([ID, OTHER]);
		expect(findMediaIds({ posts: array(fields) }, { posts: [{ body: nested }] })).toEqual([
			ID,
			OTHER
		]);
	});

	it('is summarized by its first line', () => {
		const body = doc(image(), paragraph(), list([paragraph(words('First '), words('line'))]));
		expect(summarize(fields, { body })).toBe('First line');
		expect(summarize(fields, {})).toBe(undefined);
	});
});

describe('groupLinks', () => {
	it('makes one link of its pieces', () => {
		const [content] = read(
			doc(
				paragraph(
					words('See '),
					words('our ', link('/a')),
					words('page', link('/a'), { type: 'bold' }),
					words('other', link('/b')),
					{ type: 'hardBreak' }
				)
			)
		).content as { content: RichTextInline[] }[];

		const groups = groupLinks(content?.content ?? []);
		expect(groups.map(({ href, nodes }) => [href, nodes.length])).toEqual([
			[undefined, 1],
			['/a', 2],
			['/b', 1],
			[undefined, 1]
		]);
	});
});
