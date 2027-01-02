import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { isSigned, signLink } from './signed-links.js';

const FILE = '/_/media/0b9f6f0e-6a53-4b6c-9d0a-0f4b7a3e2c11/Order.pdf';
const OTHER = FILE.replace('0b9f', '1b9f');

const works = (link: string, secret = 'secret') =>
	isSigned(secret, new URL(link, 'https://site.test'));

beforeEach(() => void vi.useFakeTimers({ now: new Date('2027-01-02T10:00:00Z') }));
afterEach(() => void vi.useRealTimers());

it('works until it expires', () => {
	const link = signLink('secret', FILE, 5);
	expect(link).toMatch(/Order\.pdf\?expires=\d+&signature=[\da-f]{64}$/);
	expect(works(link)).toBe(true);
	vi.advanceTimersByTime(5 * 60_000 - 1);
	expect(works(link)).toBe(true);
	vi.advanceTimersByTime(1);
	expect(works(link)).toBe(false);
});

it('only works as it was made', () => {
	const link = signLink('secret', FILE, 5);
	const { search, searchParams } = new URL(link, 'https://site.test');
	const later = Number(searchParams.get('expires')) + 60;
	for (const wrong of [
		FILE,
		OTHER + search,
		link.replace(/expires=\d+/, `expires=${later}`),
		link.replace(/expires=(\d+)/, 'expires=0$1x'),
		link.replace(/signature=.+/, 'signature='),
		link.slice(0, -1),
		// The address of an image has no id, so it can't be signed.
		`/_/media/private/0b9f6f0e-6a53-4b6c-9d0a-0f4b7a3e2c11/640.webp${search}`
	]) {
		expect(works(wrong), wrong).toBe(false);
	}
	expect(works(link, 'another secret')).toBe(false);
});

it('refuses what is not a file, and times that make no sense', () => {
	for (const url of ['/about', 'https://else.test/a.pdf', '/_/media/private/a/640.webp']) {
		expect(() => signLink('secret', url, 5)).toThrow('is not the address of a file');
	}
	for (const minutes of [0, -1, NaN, Infinity]) {
		expect(() => signLink('secret', FILE, minutes)).toThrow('has to be more than 0');
	}
});
