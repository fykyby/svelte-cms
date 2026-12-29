import { expect, it } from 'vitest';
import { toLabel } from './labels.js';

it.each([
	['title', 'Title'],
	['siteName', 'Site name'],
	['footer-columns', 'Footer columns'],
	['share_image2', 'Share image2']
])('turns %s into a label', (name, label) => {
	expect(toLabel(name)).toBe(label);
});
