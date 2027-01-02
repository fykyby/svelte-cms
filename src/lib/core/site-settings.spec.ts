import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { getShareUrl } from './media.js';
import { readProfiles, saveIdentitySchema } from './site-identity.js';
import { saveVerificationSchema } from './site-settings.js';

describe('saveVerificationSchema', () => {
	const read = (google: string) => v.safeParse(saveVerificationSchema, { google }).output;

	it.each([
		['the code', ' abc_-1 '],
		['the whole tag', '<meta name="google-site-verification" content="abc_-1" />'],
		['a tag with single quotes', "<meta content='abc_-1' name='google-site-verification'>"]
	])('accepts %s', (_, text) => {
		expect(read(text)).toEqual({ google: 'abc_-1', bing: '' });
	});

	it('refuses anything else', () => {
		expect(v.safeParse(saveVerificationSchema, { google: '<script>' }).success).toBe(false);
	});
});

describe('saveIdentitySchema', () => {
	const isValid = (values: object) => v.safeParse(saveIdentitySchema, values).success;

	it('needs nothing, but checks what is filled in', () => {
		expect(isValid({ name: '', email: '', profiles: '' })).toBe(true);
		expect(isValid({ email: 'nobody' })).toBe(false);
		expect(isValid({ profiles: 'https://a.test/me\n\nhttps://b.test' })).toBe(true);
		expect(isValid({ profiles: 'https://a.test\njavascript:alert(1)' })).toBe(false);
	});

	it('reads one address from each line', () => {
		expect(readProfiles(' https://a.test \n\nhttps://b.test\nhttps://a.test')).toEqual([
			'https://a.test',
			'https://b.test'
		]);
	});
});

describe('getShareUrl', () => {
	const folder = '0b7a4a52-7a0e-4a39-9c53-6d7f0c1f7a11';

	it('leads to the CMS, also if images have a public address', () => {
		const share = `/_/media/public/${folder}/share.jpg`;
		expect(getShareUrl({ src: `/_/media/public/${folder}/1280.webp` })).toBe(share);
		expect(getShareUrl({ src: `https://cdn.test/files/public/${folder}/640.webp` })).toBe(share);
	});

	it('leaves an image from elsewhere as it is', () => {
		expect(getShareUrl({ src: 'https://else.test/a.png' })).toBe('https://else.test/a.png');
	});
});
