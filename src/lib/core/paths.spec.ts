import { describe, expect, it } from 'vitest';
import { findPathProblem, previewPath, readPreviewPath } from './paths.js';

// This file loads `paths.ts` first. Modules that it imports can't use its constants while they load.
it('leaves no path undefined in the modules that it imports', async () => {
	const modules = import.meta.glob<Record<string, unknown>>(['./*.ts', '!./*.spec.ts']);

	for (const [file, load] of Object.entries(modules)) {
		for (const [name, value] of Object.entries(await load())) {
			if (typeof value === 'string') expect(value, `${name} in ${file}`).not.toContain('undefined');
		}
	}
});

describe('findPathProblem', () => {
	it.each(['/', '/about', 'blog/2026/hello-world', '/o-nas/zażółć', '/file.html'])(
		'accepts "%s"',
		(path) => {
			expect(findPathProblem(path)).toBeUndefined();
		}
	);

	it.each(['/_/admin', '/a b', '/a?b', '/a#b', '/a/../b', '/.', '/%2e', '/<b>', '/a\\b'])(
		'refuses "%s"',
		(path) => {
			expect(findPathProblem(path)).toBeTruthy();
		}
	);
});

describe('readPreviewPath', () => {
	it.each(['/', '/about', '/posts/hello'])('finds "%s" in the path of its preview', (path) => {
		expect(readPreviewPath(previewPath(path))).toBe(path);
		// Without the slash at the start, as the params of a route have it.
		expect(readPreviewPath(previewPath(path).slice(1))).toBe(path);
	});

	it.each(['/', '/about', '/_/previews', '/_/admin', '/preview/about'])(
		'does not take "%s" for a preview',
		(path) => {
			expect(readPreviewPath(path)).toBeUndefined();
		}
	);
});
