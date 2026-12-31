import { createHash } from 'node:crypto';
import { createServer } from 'node:http';

/** The app under test asks for the numbers of Search Console here. */
export const GOOGLE_PORT = 4175;
export const googleEndpoint = `http://127.0.0.1:${GOOGLE_PORT}`;

export const googleAccount = 'ada@google.test';
const SCOPE = 'openid email https://www.googleapis.com/auth/webmasters';

/** Stands in for Google. */
export async function openGoogle(site: string) {
	let submitted = false;
	/** What the app has to prove when it uses the code. */
	let challenge = '';
	let revoked = 0;
	/** What the numbers wait for. */
	let held: Promise<void> | undefined;

	const giveToken = (body: string) => {
		const sent = new URLSearchParams(body);
		const isRight =
			sent.get('client_id') === 'client' &&
			sent.get('client_secret') === 'client-secret' &&
			(sent.get('grant_type') === 'refresh_token'
				? sent.get('refresh_token') === 'lasting'
				: createHash('sha256')
						.update(sent.get('code_verifier') ?? '')
						.digest('base64url') === challenge);
		if (!isRight) return undefined;
		const claims = Buffer.from(JSON.stringify({ email: googleAccount })).toString('base64url');
		return {
			access_token: 'token',
			expires_in: 3600,
			refresh_token: 'lasting',
			scope: SCOPE,
			id_token: `head.${claims}.signature`
		};
	};

	const answer = (method: string, url: string, body: string): unknown => {
		if (url === '/token') return giveToken(body);
		if (url === '/revoke') return { revoked: ++revoked };
		if (url === '/webmasters/v3/sites') {
			return {
				siteEntry: [
					{ siteUrl: 'sc-domain:example.test', permissionLevel: 'siteOwner' },
					{ siteUrl: `${site}/`, permissionLevel: 'siteFullUser' },
					{ siteUrl: 'https://not-verified.test/', permissionLevel: 'siteUnverifiedUser' }
				]
			};
		}
		if (url.endsWith('/index:inspect')) {
			return {
				inspectionResult: {
					indexStatusResult: { verdict: 'PASS', coverageState: 'Submitted and indexed' }
				}
			};
		}
		if (url.includes('/sitemaps/')) {
			if (method === 'PUT') submitted = true;
			return submitted ? { lastSubmitted: '2026-06-01T10:00:00Z', isPending: true } : undefined;
		}

		const { dimensions, startDate } = JSON.parse(body) as {
			dimensions: string[];
			startDate: string;
		};
		const row = (key: string, clicks: number) => ({
			keys: [key],
			clicks,
			impressions: clicks * 20,
			ctr: 0.05,
			position: 7.25
		});
		if (dimensions[0] === 'page') {
			return { rows: [row(`${site}/about`, 30), row(`${site}/`, 12)] };
		}
		if (dimensions[0] === 'query') return { rows: [row('svelte cms', 25), row('cms', 4)] };
		if (dimensions[0] === 'date') {
			const start = Date.parse(startDate);
			const days = Array.from({ length: 28 }, (_, index) => index);
			return {
				rows: days.map((day) =>
					row(new Date(start + day * 86_400_000).toISOString().slice(0, 10), (day * 7) % 11)
				)
			};
		}
		return { rows: [row('', 1234)] };
	};

	const server = createServer((request, response) => {
		let body = '';
		request.on('data', (chunk: Buffer) => (body += chunk.toString()));
		request.on('end', () => {
			const url = new URL(request.url ?? '', googleEndpoint);
			if (url.pathname === '/auth') {
				// Agrees at once, like someone who clicks through.
				challenge = url.searchParams.get('code_challenge') ?? '';
				const back = new URL(url.searchParams.get('redirect_uri') ?? '');
				back.searchParams.set('state', url.searchParams.get('state') ?? '');
				back.searchParams.set('code', 'once');
				response.writeHead(302, { location: back.href }).end();
				return;
			}
			const send = () => {
				const result = answer(request.method ?? 'GET', request.url ?? '', body);
				response.writeHead(result ? 200 : 404, { 'content-type': 'application/json' });
				response.end(JSON.stringify(result ?? {}));
			};
			if (held && url.pathname.endsWith('/searchAnalytics/query')) void held.then(send);
			else send();
		});
	});
	await new Promise<void>((done, fail) => {
		server.once('error', fail);
		server.listen(GOOGLE_PORT, '127.0.0.1', done);
	});
	return {
		/** How many logins the app has ended. */
		countRevoked: () => revoked,
		/** Keeps the numbers back, like a slow connection, until the returned function is called. */
		holdNumbers: () => {
			const { promise, resolve } = Promise.withResolvers<void>();
			held = promise;
			return resolve;
		},
		close: () =>
			new Promise<void>((done) => {
				server.close(() => done());
				server.closeAllConnections();
			})
	};
}
