import { createSign } from 'node:crypto';
import * as v from 'valibot';
import { openSearchConsole, type SearchConsoleApi } from './api.js';
import { report, SearchConsoleError, send } from './send.js';
import { createTokenCache } from './token-cache.js';

const READ = 'https://www.googleapis.com/auth/webmasters.readonly';
const WRITE = 'https://www.googleapis.com/auth/webmasters';

const keySchema = v.object({
	client_email: v.pipe(v.string(), v.nonEmpty()),
	private_key: v.pipe(v.string(), v.nonEmpty()),
	token_uri: v.optional(v.pipe(v.string(), v.url()), 'https://oauth2.googleapis.com/token')
});

/** Uses Search Console with the JSON key of a service account. */
export function openWithKey(
	key: string,
	endpoint?: string
): { account: string; api: SearchConsoleApi } {
	const account = readKey(key);

	const getToken = createTokenCache(async (scope) => {
		const now = Math.floor(Date.now() / 1000);
		const toPart = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
		const content = [
			toPart({ alg: 'RS256', typ: 'JWT' }),
			toPart({
				iss: account.client_email,
				scope,
				aud: account.token_uri,
				iat: now,
				exp: now + 60 * 60
			})
		].join('.');
		const signature = createSign('RSA-SHA256').update(content).sign(account.private_key);
		const response = await send(account.token_uri, {
			method: 'POST',
			body: new URLSearchParams({
				grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
				assertion: `${content}.${signature.toString('base64url')}`
			})
		});
		if (!response.ok) {
			await report(response);
			throw new SearchConsoleError('Google refused the key of the service account.');
		}
		const { access_token: value } = v.parse(
			v.object({ access_token: v.string() }),
			await response.json()
		);
		return { value, seconds: 60 * 60 };
	});

	return {
		account: account.client_email,
		api: openSearchConsole({
			account: account.client_email,
			getToken: (canWrite) => getToken(canWrite ? WRITE : READ),
			endpoint
		})
	};
}

function readKey(key: string) {
	if (!key) throw new Error('searchConsole: `key` is empty');
	try {
		return v.parse(keySchema, JSON.parse(key));
	} catch {
		// Without the reason, as that could show parts of the key.
		throw new Error('searchConsole: `key` is not the JSON key of a service account');
	}
}
