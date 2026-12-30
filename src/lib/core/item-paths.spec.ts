import { describe, expect, it } from 'vitest';
import { defineCollection } from './definitions.js';
import { text } from './fields.js';
import {
	compareTemplatePaths,
	fillTemplatePath,
	findPathRelationProblem,
	findPathRelations,
	findTemplatePathProblem,
	getPathRelations,
	matchTemplatePath
} from './item-paths.js';
import { relation } from './relations.js';

const NESTED = '/[category.section]/[category]/[slug]';

describe('matchTemplatePath', () => {
	it.each([
		['/posts/hello', '/posts/[slug]', { slug: 'hello' }],
		['a/b/hello/', '/a/b/[slug]', { slug: 'hello' }],
		['/hello', '/[slug]', { slug: 'hello' }],
		['/work/news/hello', NESTED, { 'category.section': 'work', category: 'news', slug: 'hello' }],
		['/c/news/posts/hello', '/c/[category]/posts/[slug]', { category: 'news', slug: 'hello' }],
		['/a/a/hello', '/[category]/[category]/[slug]', { category: 'a', slug: 'hello' }]
	])('reads "%s" with "%s"', (path, template, values) => {
		expect(Object.fromEntries(matchTemplatePath(path, template) ?? [])).toEqual(values);
	});

	it.each([
		['/', '/[slug]'],
		['/posts/[slug]', '/posts/[slug]'],
		['/posts/_x', '/posts/[slug]'],
		['/news/hello', '/posts/[slug]'],
		['/posts/a/hello', '/posts/[slug]'],
		['/news/hello', NESTED],
		['/a/b/hello', '/[category]/[category]/[slug]'],
		['/about', '/about']
	])('finds nothing in "%s" with "%s"', (path, template) => {
		expect(matchTemplatePath(path, template)).toBeUndefined();
	});
});

describe('fillTemplatePath', () => {
	it('fills in slugs as they are', () => {
		expect(fillTemplatePath('/posts/[slug]', new Map([['slug', 'a$&b']]))).toBe('/posts/a$&b');
	});

	it('fills in relations, and leaves the rest of an address alone', () => {
		const values = new Map([
			['slug', 'hello'],
			['category', 'n$&'],
			['category.section', 'work']
		]);
		expect(fillTemplatePath(NESTED, values)).toBe('/work/n$&/hello');
		expect(fillTemplatePath('/[category]?a[x]=[y]&s=[slug]', values)).toBe('/n$&?a[x]=[y]&s=hello');
	});

	it('gives nothing if a value is missing', () => {
		expect(fillTemplatePath('/[category]/[slug]', new Map([['slug', 'a']]))).toBeUndefined();
	});
});

it('finds the relations in a path', () => {
	expect(findPathRelations(NESTED)).toEqual(['category.section', 'category']);
	expect(findPathRelations('/posts/[slug]')).toEqual([]);
});

it('puts the path that says more first', () => {
	const paths = ['/[category]/[slug]', '/posts/[slug]', '/a/[slug]'];
	expect(paths.sort(compareTemplatePaths)).toEqual([
		'/a/[slug]',
		'/posts/[slug]',
		'/[category]/[slug]'
	]);
});

describe('findTemplatePathProblem', () => {
	it.each(['/posts/[slug]', '/[slug]', '/about', '/', '/posts/[id]/[slug]', NESTED])(
		'accepts "%s"',
		(path) => {
			expect(findTemplatePathProblem(path)).toBeUndefined();
		}
	);

	it.each([
		'/[slug]/more',
		'/[slug]/[slug]',
		'/posts/[id]',
		'/_/[slug]',
		'/_/[category]/[slug]',
		'/posts/x[slug]',
		'/x[category]/[slug]',
		'/[]/[slug]',
		'/[a.]/[slug]'
	])('refuses "%s"', (path) => {
		expect(findTemplatePathProblem(path)).toBeTruthy();
	});
});

describe('the relations of a collection', () => {
	const define = (name: string, fields: Parameters<typeof defineCollection>[0]['fields']) =>
		defineCollection({ name, label: name, itemLabel: name, fields });
	const sections = define('sections', { name: text() });
	const categories = define('categories', {
		section: relation(sections, { required: true }),
		parent: relation('self', { required: true })
	});
	const posts = define('posts', {
		title: text({ required: true }),
		category: relation(categories, { required: true }),
		optional: relation(categories),
		many: relation(categories, { required: true, many: true })
	});

	it('can be in its path if there is always exactly one item', () => {
		expect(getPathRelations(posts)).toEqual(['category', 'category.section']);
		expect(findPathRelationProblem(NESTED, posts)).toBeUndefined();
	});

	it.each(['optional', 'many', 'title', 'missing', 'category.parent', 'category.section.name'])(
		'refuses [%s]',
		(name) => {
			expect(findPathRelationProblem(`/[${name}]/[slug]`, posts)).toContain('[category.section]');
		}
	);

	it('says so if there are none', () => {
		expect(findPathRelationProblem('/[name]/[slug]', sections)).toContain('no required relation');
	});
});
