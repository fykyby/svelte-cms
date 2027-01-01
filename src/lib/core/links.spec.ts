import type { Component } from 'svelte';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { block, defineConfig, layout } from './config.js';
import { findInPage, readPage, validatePage } from './content.js';
import { defineBlock, defineCollection, defineLayout } from './definitions.js';
import { array, findTargetLinks, link, richText, showFields, text } from './fields.js';
import { applyFormat, defineFormat } from './formats.js';
import { findColumnLinks, readColumns } from './item-lists.js';
import { isLink, readLinkTarget, showLink, toLink } from './links.js';

const ABOUT = 'page:0b9f6f0e-6a53-4b6c-9d0a-0f4b7a3e2c11';
const POST = 'item:7c1de0b2-52a4-4f0f-8a55-3d1f6d2f9b22';
const GONE = 'page:7c1de0b2-52a4-4f0f-8a55-3d1f6d2f9b22';
const paths = new Map([
	[ABOUT, '/about'],
	[POST, '/posts/hello']
]);

const linked = (text: string, href: string) => ({
	type: 'text',
	text,
	marks: [{ type: 'bold' }, { type: 'link', attrs: { href } }]
});
const doc = (...content: unknown[]) => ({
	type: 'doc',
	content: [{ type: 'blockquote', content: [{ type: 'paragraph', content }] }]
});

describe('readLinkTarget', () => {
	it('reads what toLink writes', () => {
		for (const link of [ABOUT, POST, `${ABOUT}#team`, `${ABOUT}?a=b#c`]) {
			const target = readLinkTarget(link);
			expect(target && toLink(target)).toBe(link);
		}
	});

	it.each(['', '/about', 'page:', 'page:1', ABOUT.replace('page', 'file'), ` ${ABOUT}`])(
		'finds none in "%s"',
		(link) => {
			expect(readLinkTarget(link)).toBeUndefined();
		}
	);
});

describe('showLink', () => {
	it('gives the current path, or nothing if it leads nowhere', () => {
		expect(showLink(ABOUT, paths)).toBe('/about');
		expect(showLink(GONE, paths)).toBe('');
		expect(showLink(ABOUT, undefined)).toBe('');
		expect(showLink('https://example.com', paths)).toBe('https://example.com');
		expect(showLink('javascript:alert(1)', paths)).toBe('');
	});

	it('keeps what comes after the path, if it is allowed', () => {
		expect(showLink(`${ABOUT}?a=b#team`, paths)).toBe('/about?a=b#team');
		expect(showLink(`${GONE}#team`, paths)).toBe('');
		for (const suffix of ['team', '/team', '#our team', '.evil.example']) {
			expect(isLink(ABOUT + suffix)).toBe(false);
			expect(showLink(ABOUT + suffix, paths)).toBe('');
			// It stays in the draft, to be corrected.
			expect(readLinkTarget(ABOUT + suffix)?.suffix).toBe(suffix);
		}
	});
});

describe('links in fields', () => {
	const fields = { href: link({ required: true }), list: array({ to: link() }), body: richText() };
	const data = {
		href: ABOUT,
		list: [{ to: POST }, { to: '/typed' }, { to: GONE }],
		body: doc(linked('post', POST), linked('gone', GONE), linked('typed', '/typed'))
	};

	it('are allowed, found and replaced by their paths', () => {
		expect(v.is(fields.href.schema, ABOUT)).toBe(true);
		expect(v.is(fields.body.schema, data.body)).toBe(true);
		expect(findTargetLinks(fields, data)).toEqual([ABOUT, POST, GONE, POST, GONE]);

		const bold = { type: 'bold' };
		const shown = (href: string) => [bold, { type: 'link', attrs: { href } }];
		expect(showFields(fields, data, new Map(), { links: paths })).toEqual({
			href: '/about',
			list: [{ to: '/posts/hello' }, { to: '/typed' }, { to: '' }],
			body: doc(
				{ type: 'text', text: 'post', marks: shown('/posts/hello') },
				{ type: 'text', text: 'gone', marks: [bold] },
				{ type: 'text', text: 'typed', marks: shown('/typed') }
			)
		});
	});

	it('are formatted and listed by their path', () => {
		const format = defineFormat({ name: 'x', label: 'X', kind: 'link', show: (to) => `To ${to}` });
		expect(applyFormat(format, link(), ABOUT, { links: paths })).toBe('To /about');
		expect(applyFormat(format, link(), GONE, { links: paths })).toBe('');

		const posts = defineCollection({
			name: 'posts',
			label: 'Posts',
			fields: { title: text(), source: link(), body: richText() }
		});
		const post = { title: 'Hello', source: ABOUT, body: doc(linked('x', POST)) };
		expect(findColumnLinks(posts, ['source', 'body'], post)).toEqual([ABOUT]);
		expect(readColumns(posts, ['source'], post, new Map(), paths)).toEqual({ source: '/about' });
		const typed = { ...post, source: '/typed' };
		const anchor = { ...post, source: `${ABOUT}#team` };
		expect(findColumnLinks(posts, ['source'], anchor)).toEqual([`${ABOUT}#team`]);
		expect(readColumns(posts, ['source'], anchor, new Map(), paths)).toEqual({
			source: '/about#team'
		});
		expect(readColumns(posts, ['source'], typed, new Map(), paths)).toEqual({ source: '/typed' });
	});
});

describe('links on a page', () => {
	const component = (() => ({})) as unknown as Component<Record<string, unknown>>;
	const posts = defineCollection({
		name: 'posts',
		label: 'Posts',
		fields: { title: text(), source: link() }
	});
	const cards = defineBlock({
		name: 'cards',
		label: 'Cards',
		fields: { cards: array({ href: link(), more: link() }) },
		settings: { anchor: link() }
	});
	const main = defineLayout({ name: 'main', label: 'Main', fields: { home: link() } });
	const config = defineConfig({
		blocks: [block(cards, component)],
		layouts: [layout(main, component)],
		collections: [posts]
	});

	it('are found in layouts, settings and fixed values, and shown everywhere', () => {
		const page = validatePage(config, {
			title: 'Links',
			layout: 'main',
			blocks: [
				{
					id: '1',
					type: 'cards',
					data: {},
					settings: { anchor: POST },
					connections: {
						cards: {
							collection: 'posts',
							fields: { href: { from: 'source' }, more: { value: GONE } },
							order: 'desc',
							limit: 3
						}
					}
				}
			]
		});
		const complete = { ...page, blocks: page.blocks.filter((block) => 'type' in block) };
		const saved = { version: 1, data: { home: ABOUT } };
		expect(findInPage(config, complete, saved, findTargetLinks)).toEqual([ABOUT, POST, GONE]);

		const item = {
			id: '1',
			slug: 'hello',
			url: '/posts/hello',
			publishedAt: new Date(0),
			createdAt: new Date(0),
			updatedAt: new Date(0),
			data: { title: 'Hello', source: ABOUT }
		};
		const list = { items: [item], total: 1, perPage: 3, page: 1, pageCount: 1 };
		const shown = readPage(config, complete, saved, new Map(), {
			lists: new Map([['1.cards', list]]),
			links: paths
		});
		expect(shown.layout.data).toEqual({ home: '/about' });
		expect(shown.blocks[0]?.data).toEqual({
			cards: [{ href: '/about', more: '' }],
			settings: { anchor: '/posts/hello' }
		});
	});
});
