import * as v from 'valibot';
import { openSearchConsole, type SearchConsoleApi } from './api.js';
import { report, SearchConsoleError, send } from './send.js';
import { createTokenCache } from './token-cache.js';

const SEARCH_CONSOLE = 'https://www.googleapis.com/auth/webmasters';

const tokenSchema = v.object({
	access_token: v.string(),
	expires_in: v.optional(v.number(), 60 * 60),
	refresh_token: v.optional(v.string()),
	scope: v.optional(v.string(), ''),
	id_token: v.optional(v.string())
});

export interface GoogleLoginOptions {
	clientId: string;
	clientSecret: string;
	/** Where to send requests instead of Google. For tests. */
	endpoint?: string;
}

/** Connects the Google account of an admin, which has access to Search Console already. */
export interface GoogleLogin {
	/** Where Google asks for permission. It then sends the browser to `redirectUri`. */
	getUrl: (request: { redirectUri: string; state: string; challenge: string }) => string;
	/** Turns the code that Google sent along into a login that lasts. */
	finish: (answer: {
		code: string;
		redirectUri: string;
		verifier: string;
	}) => Promise<{ account: string; refreshToken: string } | 'incomplete'>;
	open: (login: { account: string; refreshToken: string }) => SearchConsoleApi;
	/** Ends the login at Google, too. */
	revoke: (refreshToken: string) => Promise<void>;
}

export function createGoogleLogin({
	clientId,
	clientSecret,
	endpoint
}: GoogleLoginOptions): GoogleLogin {
	if (!clientId) throw new Error('searchConsole: `clientId` is empty');
	if (!clientSecret) throw new Error('searchConsole: `clientSecret` is empty');

	const loginUrl = endpoint ? `${endpoint}/auth` : 'https://accounts.google.com/o/oauth2/v2/auth';
	const tokenApi = endpoint ?? 'https://oauth2.googleapis.com';

	const askForToken = (values: Record<string, string>) =>
		send(`${tokenApi}/token`, {
			method: 'POST',
			body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...values })
		});

	return {
		getUrl({ redirectUri, state, challenge }) {
			const url = new URL(loginUrl);
			url.search = new URLSearchParams({
				client_id: clientId,
				redirect_uri: redirectUri,
				response_type: 'code',
				scope: `openid email ${SEARCH_CONSOLE}`,
				state,
				code_challenge: challenge,
				code_challenge_method: 'S256',
				// Only then does Google send a login that lasts, and only if it asks again.
				access_type: 'offline',
				prompt: 'consent'
			}).toString();
			return url.href;
		},

		async finish({ code, redirectUri, verifier }) {
			const response = await askForToken({
				grant_type: 'authorization_code',
				code,
				redirect_uri: redirectUri,
				code_verifier: verifier
			});
			if (!response.ok) {
				await report(response);
				throw new SearchConsoleError('Google refused the login.');
			}
			const { scope, refresh_token, id_token } = v.parse(tokenSchema, await response.json());
			// Google lets people turn off single permissions.
			if (!refresh_token || !scope.split(' ').includes(SEARCH_CONSOLE)) return 'incomplete';
			return { account: readEmail(id_token) ?? 'Google account', refreshToken: refresh_token };
		},

		open({ account, refreshToken }) {
			const getToken = createTokenCache(async () => {
				const response = await askForToken({
					grant_type: 'refresh_token',
					refresh_token: refreshToken
				});
				if (!response.ok) {
					const details = await report(response);
					throw new SearchConsoleError(
						details.includes('invalid_grant')
							? `The login of ${account} at Google has ended. An admin can connect it again under Search performance.`
							: 'Google refused the client ID or secret of the app.'
					);
				}
				const token = v.parse(tokenSchema, await response.json());
				return { value: token.access_token, seconds: token.expires_in };
			});
			return openSearchConsole({ account, getToken: () => getToken(SEARCH_CONSOLE), endpoint });
		},

		async revoke(refreshToken) {
			const response = await send(`${tokenApi}/revoke`, {
				method: 'POST',
				body: new URLSearchParams({ token: refreshToken })
			});
			if (!response.ok) await report(response);
		}
	};
}

/** Google sent it itself, over a safe connection, so its signature needs no check. */
function readEmail(idToken: string | undefined): string | undefined {
	try {
		const claims: unknown = JSON.parse(
			Buffer.from(idToken?.split('.')[1] ?? '', 'base64url').toString()
		);
		return v.parse(v.object({ email: v.string() }), claims).email;
	} catch {
		return undefined;
	}
}
