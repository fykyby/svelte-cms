import { createRawSnippet, type Component } from 'svelte';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { block, defineConfig, layout } from '../core/config.js';
import { defineBlock, defineLayout } from '../core/definitions.js';
import PageView from './PageView.svelte';

const fail = (() => {
	throw new Error('Not finished');
}) as unknown as Component<Record<string, unknown>>;
/** Shows nothing but itself, and for a layout also what is in it. */
const works = ((anchor: Comment, { children }: { children?: (anchor: Comment) => void }) => {
	anchor.before(Object.assign(document.createElement('p'), { textContent: 'It works' }));
	children?.(anchor);
}) as unknown as Component<Record<string, unknown>>;

const define = (name: string, label: string) => defineBlock({ name, label, fields: {} });
const configure = (Layout: typeof works) =>
	defineConfig({
		blocks: [block(define('good', 'Good'), works), block(define('bad', 'Bad'), fail)],
		layouts: [layout(defineLayout({ name: 'main', label: 'Main', fields: {} }), Layout)]
	});

const page = {
	title: 'Page',
	description: '',
	index: true,
	breadcrumbs: [],
	layout: { name: 'main', data: {} },
	blocks: [
		{ id: '1', type: 'bad', data: {} },
		{ id: '2', type: 'good', data: {} }
	]
};
const broken = createRawSnippet((label: () => string) => ({
	render: () => `<p>Broken: ${label()}</p>`
}));

describe('PageView', () => {
	it('shows the rest of a page if a block fails', async () => {
		const { container } = await render(PageView, { config: configure(works), page, broken });

		expect(container.textContent).toContain('Broken: Bad');
		expect(container.textContent?.match(/It works/g)).toHaveLength(2);
	});

	it('shows the blocks of a page if its layout fails', async () => {
		const { container } = await render(PageView, { config: configure(fail), page, broken });

		expect(container.textContent).toContain('Broken: Main');
		expect(container.textContent).toContain('It works');
	});
});
