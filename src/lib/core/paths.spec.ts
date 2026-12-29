import { describe, expect, it } from 'vitest';
import { findPathProblem } from './paths.js';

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
