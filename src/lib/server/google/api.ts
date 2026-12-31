import * as v from 'valibot';
import { report, SearchConsoleError, send } from './send.js';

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

const sitesSchema = v.object({
	siteEntry: v.optional(
		v.array(v.object({ siteUrl: v.string(), permissionLevel: v.optional(v.string()) })),
		[]
	)
});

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

/**
 * Reads what Google knows about a site. `property` is what Search Console calls it:
 * `https://example.com/` or `sc-domain:example.com`.
 */
export interface SearchConsoleApi {
	query: (property: string, query: AnalyticsQuery) => Promise<AnalyticsRow[]>;
	inspect: (property: string, url: string) => Promise<Inspection>;
	/** Undefined if it was never submitted. */
	getSitemap: (property: string, url: string) => Promise<SubmittedSitemap | undefined>;
	submitSitemap: (property: string, url: string) => Promise<void>;
	/** The properties that the account can read. */
	listProperties: () => Promise<string[]>;
}

export interface SearchConsoleAccess {
	/** The email that needs access, for messages. */
	account: string;
	/** Gives a token for requests, which only has to be able to change something for some. */
	getToken: (canWrite: boolean) => Promise<string>;
	/** Where to send requests instead of Google. For tests. */
	endpoint?: string;
}

export function openSearchConsole({
	account,
	getToken,
	endpoint
}: SearchConsoleAccess): SearchConsoleApi {
	const api = `${endpoint ?? 'https://www.googleapis.com'}/webmasters/v3/sites`;
	const inspectionApi = endpoint ?? 'https://searchconsole.googleapis.com';
	const toPath = (property: string) => `${api}/${encodeURIComponent(property)}`;

	async function call(
		url: string,
		{ method = 'GET', body, property }: { method?: string; body?: object; property?: string } = {}
	): Promise<Response | undefined> {
		const response = await send(url, {
			method,
			headers: {
				authorization: `Bearer ${await getToken(method === 'PUT')}`,
				...(body ? { 'content-type': 'application/json' } : {})
			},
			body: body && JSON.stringify(body)
		});
		if (response.ok) return response;
		if (response.status === 404 && method === 'GET') return;
		await report(response);
		if (response.status === 403) {
			throw new SearchConsoleError(
				`${account} has no access to ${property ?? 'Search Console'}, or not enough. Give it full permission there, and turn on the Search Console API in Google Cloud.`
			);
		}
		if (response.status === 429) {
			throw new SearchConsoleError('Google got too many requests today. Try again later.');
		}
		throw new SearchConsoleError(`Google couldn't answer: error ${response.status}.`);
	}

	return {
		async query(property, { startDate, endDate, dimensions = [], page, limit }) {
			const response = await call(`${toPath(property)}/searchAnalytics/query`, {
				property,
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

		async inspect(property, url) {
			const response = await call(`${inspectionApi}/v1/urlInspection/index:inspect`, {
				property,
				method: 'POST',
				body: { inspectionUrl: url, siteUrl: property }
			});
			return (await read(inspectionSchema, response)).inspectionResult;
		},

		async getSitemap(property, url) {
			const path = `${toPath(property)}/sitemaps/${encodeURIComponent(url)}`;
			const response = await call(path, { property });
			return response && read(sitemapSchema, response);
		},

		async submitSitemap(property, url) {
			const path = `${toPath(property)}/sitemaps/${encodeURIComponent(url)}`;
			await call(path, { property, method: 'PUT' });
		},

		async listProperties() {
			const { siteEntry } = await read(sitesSchema, await call(api));
			return (
				siteEntry
					.filter(({ permissionLevel }) => permissionLevel !== 'siteUnverifiedUser')
					.map(({ siteUrl }) => siteUrl)
					// Accounts on YouTube and the like are listed too.
					.filter((url) => /^(https?:\/\/|sc-domain:)/.test(url))
					.sort()
			);
		}
	};
}

async function read<Schema extends v.GenericSchema>(
	schema: Schema,
	response: Response | undefined
): Promise<v.InferOutput<Schema>> {
	const result = v.safeParse(schema, await response?.json().catch(() => undefined));
	if (result.success) return result.output;
	throw new SearchConsoleError('Google sent an answer that the CMS does not understand.');
}
