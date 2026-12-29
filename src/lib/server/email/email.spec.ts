import { afterEach, describe, expect, it, vi } from 'vitest';
import { logEmails } from './log-emails.js';
import { confirmEmailEmail, passwordResetEmail } from './messages.js';
import { resend } from './resend.js';
import { smtp } from './smtp.js';

const LINK = 'https://example.com/_/admin/reset-password?token=abc';
const message = passwordResetEmail('ada@example.test', LINK);

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('messages', () => {
	it.each([passwordResetEmail, confirmEmailEmail])('have the link in both versions', (write) => {
		const message = write('ada@example.test', LINK);
		expect(message.text).toContain(LINK);
		expect(message.html).toContain(`href="${LINK}"`);
	});
});

describe('resend', () => {
	const options = { apiKey: 're_test', from: 'CMS <cms@example.test>' };

	it('sends the email', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response('{}')));
		vi.stubGlobal('fetch', fetch);
		await resend(options).send(message);

		const [url, init] = fetch.mock.calls[0];
		expect(url).toBe('https://api.resend.com/emails');
		expect(init?.headers).toMatchObject({ authorization: 'Bearer re_test' });
		expect(JSON.parse(init?.body as string)).toEqual({ from: options.from, ...message });
	});

	it('says why something failed', async () => {
		vi.stubGlobal('fetch', () =>
			Promise.resolve(new Response('domain not verified', { status: 403 }))
		);
		await expect(resend(options).send(message)).rejects.toThrow('403 domain not verified');
	});

	it('refuses to start without a key', () => {
		expect(() => resend({ ...options, apiKey: '' })).toThrow('`apiKey` is empty');
	});
});

// The end-to-end tests send an email through it.
describe('smtp', () => {
	it('refuses to start with wrong options', () => {
		expect(() => smtp({ host: '', from: 'cms@example.test' })).toThrow('`host` is empty');
		expect(() => smtp({ host: 'localhost', from: '' })).toThrow('`from` is empty');
		expect(() => smtp({ host: 'localhost', from: 'cms@example.test', port: NaN })).toThrow(
			'`port` is not a port number'
		);
	});
});

describe('logEmails', () => {
	it('prints who the email is for and its link', async () => {
		const log = vi.spyOn(console, 'log').mockImplementation(() => {});
		await logEmails().send(message);
		expect(log).toHaveBeenCalledOnce();
		expect(log.mock.calls[0][0]).toContain('ada@example.test');
		expect(log.mock.calls[0][0]).toContain(LINK);
	});
});
