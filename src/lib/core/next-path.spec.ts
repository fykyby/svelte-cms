import { expect, it } from 'vitest';
import { readNext, withNext } from './next-path.js';

it('leads back to the page after logging in', () => {
	const address = withNext('/login', '/orders?page=2');
	expect(address).toBe('/login?next=%2Forders%3Fpage%3D2');
	const { searchParams } = new URL(address, 'https://site.test');
	expect(readNext(searchParams.get('next'))).toBe('/orders?page=2');
	expect(withNext('/login')).toBe('/login');
});

it('never leads to another site', () => {
	for (const wrong of [
		'https://evil.test',
		'//evil.test',
		'/\\evil.test',
		'/\t/evil.test',
		'/\n/evil.test',
		'/.//evil.test',
		'javascript:alert(1)',
		'',
		null,
		undefined,
		['/a']
	]) {
		expect(readNext(wrong, '/account')).toBe('/account');
	}
	expect(readNext('/a?b=//c#d')).toBe('/a?b=//c#d');
});
