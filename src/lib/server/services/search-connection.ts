import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { ContentError } from '../../core/content.js';
import { GOOGLE_CALLBACK_PATH } from '../../core/paths.js';
import type {
	FromGoogle,
	GoogleLoginResult,
	SearchConnection
} from '../../core/search-performance.js';
import type { Database } from '../db/index.js';
import { googleConnection } from '../db/schema.js';
import { decrypt, encrypt } from '../encryption.js';
import type { SearchConsoleApi } from '../google/api.js';
import type { SearchConsole } from '../google/search-console.js';
import { SearchConsoleError } from '../google/send.js';

export type SearchConnectionService = ReturnType<typeof createSearchConnectionService>;

/** What is needed to ask Google. */
export interface OpenConnection {
	api: SearchConsoleApi;
	account: string;
	/** What Search Console calls the site. */
	property: string;
}

const PURPOSE = 'google-login';

/** Knows which Google account the numbers of Search Console come from. */
export function createSearchConnectionService(
	db: Database,
	google: SearchConsole | undefined,
	{ origin, secret }: { origin: string; secret: string }
) {
	/** The address of the home page, which is what Search Console calls the site. */
	const site = new URL('/', origin).href;
	const redirectUri = new URL(GOOGLE_CALLBACK_PATH, origin).href;
	/** Kept while the login stays the same, as it has a token that works for an hour. */
	let opened: { stored: string; api: SearchConsoleApi } | undefined;

	async function findLogin() {
		if (google?.kind !== 'login') return;
		const [row] = await db.select().from(googleConnection);
		if (!row) return;
		const refreshToken = decrypt(row.token, secret, PURPOSE);
		// The app has another secret now, so only a new login helps.
		if (refreshToken === undefined) return;
		if (opened?.stored !== row.token) {
			const api = google.login.open({ account: row.account, refreshToken });
			opened = { stored: row.token, api };
		}
		return { account: row.account, property: row.property, refreshToken, api: opened.api };
	}

	/** The property for this site, if it is clear which one that is. */
	function guessProperty(properties: string[]): string | undefined {
		const { hostname } = new URL(site);
		return (
			properties.find((property) => property === site) ??
			properties
				.filter((property) => property.startsWith('sc-domain:'))
				.find((property) => `.${hostname}`.endsWith(`.${property.slice('sc-domain:'.length)}`))
		);
	}

	return {
		/** What the site settings show. Never has the login itself. */
		async get(): Promise<SearchConnection> {
			if (google?.kind === 'key') {
				const { account, property = site } = google;
				return { kind: 'key', account, property, redirectUri };
			}
			const login = await findLogin();
			return {
				kind: google?.kind,
				account: login?.account,
				property: login?.property ?? undefined,
				redirectUri
			};
		},

		/** Undefined until an account and a property are chosen. */
		async open(): Promise<OpenConnection | undefined> {
			if (google?.kind === 'key') {
				const { api, account, property = site } = google;
				return { api, account, property };
			}
			const login = await findLogin();
			if (!login?.property) return;
			return { api: login.api, account: login.account, property: login.property };
		},

		/** Where to send an admin to log in at Google, and a ticket that their browser keeps until then. */
		start(): { url: string; ticket: string } {
			if (google?.kind !== 'login') {
				throw new ContentError('The app has no client ID for Google yet');
			}
			const state = randomBytes(32).toString('base64url');
			const verifier = randomBytes(32).toString('base64url');
			const challenge = createHash('sha256').update(verifier).digest('base64url');
			return {
				url: google.login.getUrl({ redirectUri, state, challenge }),
				ticket: `${state}.${verifier}`
			};
		},

		/** Saves the login, once Google sent the admin back. */
		async finish(
			ticket: string | undefined,
			params: Pick<URLSearchParams, 'get'>
		): Promise<GoogleLoginResult> {
			const [state = '', verifier = ''] = ticket?.split('.') ?? [];
			if (google?.kind !== 'login' || !state || !isSame(state, params.get('state') ?? '')) {
				return 'expired';
			}
			const code = params.get('code');
			if (!code) return params.get('error') === 'access_denied' ? 'denied' : 'failed';

			try {
				const login = await google.login.finish({ code, redirectUri, verifier });
				if (login === 'incomplete') return login;
				// Without the list, the admin can still choose one later.
				const properties = await google.login
					.open(login)
					.listProperties()
					.catch(() => []);
				const values = {
					account: login.account,
					token: encrypt(login.refreshToken, secret, PURPOSE),
					property: guessProperty(properties) ?? null
				};
				await db
					.insert(googleConnection)
					.values(values)
					.onConflictDoUpdate({ target: googleConnection.id, set: values });
				return 'connected';
			} catch (error) {
				console.error("The CMS couldn't connect Google", error);
				return 'failed';
			}
		},

		/** What the connected account can read. */
		async listProperties(): Promise<FromGoogle<string[]>> {
			try {
				const login = await findLogin();
				return { data: login ? await login.api.listProperties() : [] };
			} catch (error) {
				if (!(error instanceof SearchConsoleError)) throw error;
				return { problem: error.message };
			}
		},

		async chooseProperty(property: string): Promise<void> {
			const { data, problem } = await this.listProperties();
			if (problem !== undefined) throw new ContentError(problem);
			if (!data.includes(property)) {
				throw new ContentError('The connected account has no access to this site');
			}
			await db.update(googleConnection).set({ property });
		},

		/** Forgets the login, and ends it at Google. */
		async disconnect(): Promise<void> {
			const login = await findLogin();
			await db.delete(googleConnection);
			opened = undefined;
			if (google?.kind !== 'login' || !login) return;
			// It is gone here in any case.
			await google.login.revoke(login.refreshToken).catch(() => {});
		}
	};
}

function isSame(a: string, b: string): boolean {
	const [first, second] = [Buffer.from(a), Buffer.from(b)];
	return first.length === second.length && timingSafeEqual(first, second);
}
