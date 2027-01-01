import { afterEach, describe, expect, it, vi } from 'vitest';
import { prepareEmail, sendAppEmail } from './app-email.js';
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

describe('emails of the app', () => {
	const email = { to: 'ada@example.test', subject: 'Hello', text: 'Hi' };

	it('makes the HTML from the text, without letting it add any', () => {
		const text = '<b>Hi</b> & welcome\nAda\n\nBye';
		expect(prepareEmail({ ...email, text }).html).toBe(
			'<p>&lt;b&gt;Hi&lt;/b&gt; &amp; welcome<br>Ada</p><p>Bye</p>'
		);
		expect(prepareEmail({ ...email, html: '<b>Hi</b>' }).html).toBe('<b>Hi</b>');
	});

	it('refuses more than one address, and other headers in the subject', () => {
		for (const wrong of ['a@example.test, b@example.test', 'a@example.test\nBcc: b@example.test']) {
			expect(() => prepareEmail({ ...email, to: wrong })).toThrow('`to` has to be one');
			expect(() => prepareEmail({ ...email, replyTo: wrong })).toThrow('`replyTo` has to be one');
		}
		const subject = 'Hi\r\nBcc: b@example.test';
		expect(prepareEmail({ ...email, subject }).subject).toBe('Hi Bcc: b@example.test');
	});

	it('says so if the app has no way to send them', async () => {
		await expect(sendAppEmail(undefined, email)).rejects.toThrow('pass `email` to `createCms`');
	});
});

describe('resend', () => {
	const options = { apiKey: 're_test', from: 'CMS <cms@example.test>' };

	it('sends the email', async () => {
		const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() =>
			Promise.resolve(new Response('{}'))
		);
		vi.stubGlobal('fetch', fetch);
		await resend(options).send({ ...message, replyTo: 'eve@example.test' });

		const [url, init] = fetch.mock.calls[0];
		expect(url).toBe('https://api.resend.com/emails');
		expect(init?.headers).toMatchObject({ authorization: 'Bearer re_test' });
		expect(JSON.parse(init?.body as string)).toEqual({
			from: options.from,
			...message,
			reply_to: 'eve@example.test'
		});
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
