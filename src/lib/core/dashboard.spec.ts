import { expect, it } from 'vitest';
import { draftEditorPath, contentListPath } from './dashboard.js';

it('leads to the lists', () => {
	const posts = { kind: 'item', collection: 'posts' } as const;
	expect(contentListPath({ kind: 'page' }, 'changed')).toBe('/_/admin/pages?status=changed');
	expect(contentListPath(posts, 'draft')).toBe('/_/admin/collections/posts?status=draft');
	expect(contentListPath({ kind: 'sharedBlock' }, 'draft')).toBe(
		'/_/admin/shared-blocks?sort=status'
	);
	expect(contentListPath(posts)).toBe('/_/admin/collections/posts');
	expect(contentListPath({ kind: 'layout' }, 'draft')).toBe('/_/admin/layouts');
});

it('leads to the editors', () => {
	expect(draftEditorPath({ kind: 'page', id: '1' })).toBe('/_/admin/pages/1');
	expect(draftEditorPath({ kind: 'item', collection: 'posts', id: '1' })).toBe(
		'/_/admin/collections/posts/1'
	);
	expect(draftEditorPath({ kind: 'sharedBlock', id: '1' })).toBe('/_/admin/shared-blocks/1');
	expect(draftEditorPath({ kind: 'layout', id: 'main' })).toBe('/_/admin/layouts/main');
});
