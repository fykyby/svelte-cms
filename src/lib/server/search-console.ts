import { createSign } from 'node:crypto';
import * as v from 'valibot';

const TIMEOUT_MS = 15_000;
const READ = 'https://www.googleapis.com/auth/webmasters.readonly';
const WRITE = 'https://www.googleapis.com/auth/webmasters';

export interface SearchConsoleOptions {
	/**
	 * The JSON key of a service account in Google Cloud, as text. Add the email of the account as a
	 * user of the property in Search Console, with full permission.
	 */
	key: string;
	/**
	 * What the site is called in Search Console: `sc-domain:example.com`, or an address like
	 * `https://example.com/`. Defaults to the address of the site.
	 */
	property?: string;
	/** Where to send requests instead of Google. For tests. */
	endpoint?: string;
}

/** Says what is wrong in a way that editors can read. */
export class SearchConsoleError extends Error {
	override name = 'SearchConsoleError';
}

const keySchema = v.object({
	client_email: v.pipe(v.string(), v.nonEmpty()),
	private_key: v.pipe(v.string(), v.nonEmpty()),
	token_uri: v.optional(v.pipe(v.string(), v.url()), 'https://oauth2.googleapis.com/token')
});

/** Google leaves out `rows` if there are none. */
const analyticsSchema = v.object({
	rows: v.optional(
		v.array(
			v.object({
				keys: v.optional(v.array(v.string()), []),
				clicks: v.number(),
				impressions: v.number(),
				ctr: v.number(),
				position: v.optional(v.number(), 0)
			})
		),
		[]
	)
});

export type AnalyticsRow = v.InferOutput<typeof analyticsSchema>['rows'][number];

const inspectionSchema = v.object({
	inspectionResult: v.object({
		inspectionResultLink: v.optional(v.string()),
		indexStatusResult: v.optional(
			v.object({
				verdict: v.optional(v.string()),
				coverageState: v.optional(v.string()),
				lastCrawlTime: v.optional(v.string()),
				googleCanonical: v.optional(v.string())
			}),
			{}
		)
	})
});

export type Inspection = v.InferOutput<typeof inspectionSchema>['inspectionResult'];

/** Google sends long numbers as text. */
const count = v.optional(v.pipe(v.union([v.string(), v.number()]), v.transform(Number)), 0);

const sitemapSchema = v.object({
	lastSubmitted: v.optional(v.string()),
	lastDownloaded: v.optional(v.string()),
	isPending: v.optional(v.boolean(), false),
	errors: count,
	warnings: count
});

export type SubmittedSitemap = v.InferOutput<typeof sitemapSchema>;

export interface AnalyticsQuery {
	/** The first and last day, like `2026-05-31`. */
	startDate: string;
	endDate: string;
	/** Without any, there is one row with everything together. */
	dimensions?: ('date' | 'page' | 'query')[];
	/** The full address of a page, to leave out the others. */
	page?: string;
	limit?: number;
}

/** Reads what Google knows about a site. */
export interface SearchConsole {
	/** `site` is the address of the site, which is also the property unless the app chose another. */
	query: (site: string, query: AnalyticsQuery) => Promise<AnalyticsRow[]>;
	inspect: (site: string, url: string) => Promise<Inspection>;
	/** Undefined if it was never submitted. */
	getSitemap: (site: string, url: string) => Promise<SubmittedSitemap | undefined>;
	submitSitemap: (site: string, url: string) => Promise<void>;
}

/** Shows the numbers of Google Search Console in the admin panel. */
export function searchConsole({ key, property, endpoint }: SearchConsoleOptions): SearchConsole {
	const account = readKey(key);
	const tokens = new Map<string, { value: Promise<string>; expiresAt: number }>();
	const api = endpoint ?? 'https://www.googleapis.com';
	const inspectionApi = endpoint ?? 'https://searchconsole.googleapis.com';
	const toSitePath = (site: string) =>
		`${api}/webmasters/v3/sites/${encodeURIComponent(property ?? site)}`;

	/** Tokens work for an hour, so each is used for most of it. */
	function getToken(scope: string): Promise<string> {
		const known = tokens.get(scope);
		if (known && known.expiresAt > Date.now()) return known.value;
		const value = requestToken(scope);
		tokens.set(scope, { value, expiresAt: Date.now() + 50 * 60 * 1000 });
		value.catch(() => tokens.delete(scope));
		return value;
	}

	async function requestToken(scope: string): Promise<string> {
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
		return v.parse(v.object({ access_token: v.string() }), await response.json()).access_token;
	}

	async function call(
		site: string,
		url: string,
		{ method = 'GET', body, scope = READ }: { method?: string; body?: object; scope?: string } = {}
	): Promise<Response | undefined> {
		const response = await send(url, {
			method,
			headers: {
				authorization: `Bearer ${await getToken(scope)}`,
				...(body ? { 'content-type': 'application/json' } : {})
			},
			body: body && JSON.stringify(body)
		});
		if (response.ok) return response;
		if (response.status === 404 && method === 'GET') return;
		await report(response);
		if (response.status === 403) {
			throw new SearchConsoleError(
				`${account.client_email} has no access to ${property ?? site}. Add it as a user there in Search Console, with full permission, and turn on the Search Console API in Google Cloud.`
			);
		}
		if (response.status === 429) {
			throw new SearchConsoleError('Google got too many requests today. Try again later.');
		}
		throw new SearchConsoleError(`Google couldn't answer: error ${response.status}.`);
	}

	async function read<Schema extends v.GenericSchema>(
		schema: Schema,
		response: Response | undefined
	): Promise<v.InferOutput<Schema>> {
		const result = v.safeParse(schema, await response?.json().catch(() => undefined));
		if (result.success) return result.output;
		throw new SearchConsoleError('Google sent an answer that the CMS does not understand.');
	}

	return {
		async query(site, { startDate, endDate, dimensions = [], page, limit }) {
			const response = await call(site, `${toSitePath(site)}/searchAnalytics/query`, {
				method: 'POST',
				body: {
					startDate,
					endDate,
					dimensions,
					...(limit ? { rowLimit: limit } : {}),
					...(page
						? {
								dimensionFilterGroups: [
									{ filters: [{ dimension: 'page', operator: 'equals', expression: page }] }
								]
							}
						: {})
				}
			});
			return (await read(analyticsSchema, response)).rows;
		},

		async inspect(site, url) {
			const response = await call(site, `${inspectionApi}/v1/urlInspection/index:inspect`, {
				method: 'POST',
				body: { inspectionUrl: url, siteUrl: property ?? site }
			});
			return (await read(inspectionSchema, response)).inspectionResult;
		},

		async getSitemap(site, url) {
			const response = await call(site, `${toSitePath(site)}/sitemaps/${encodeURIComponent(url)}`);
			return response && read(sitemapSchema, response);
		},

		async submitSitemap(site, url) {
			await call(site, `${toSitePath(site)}/sitemaps/${encodeURIComponent(url)}`, {
				method: 'PUT',
				scope: WRITE
			});
		}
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

async function send(url: string, init: RequestInit): Promise<Response> {
	try {
		return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
	} catch (error) {
		console.error("The CMS couldn't reach Google", error);
		throw new SearchConsoleError("Google can't be reached now. Try again later.");
	}
}

async function report(response: Response): Promise<void> {
	const details = (await response.text().catch(() => '')).slice(0, 500);
	console.error(`Google Search Console refused a request: ${response.status} ${details}`);
}
