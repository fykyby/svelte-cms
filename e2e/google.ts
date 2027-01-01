import { generateKeyPairSync } from 'node:crypto';
import { createServer } from 'node:http';

/** The app under test asks for the numbers of Search Console here. */
export const GOOGLE_PORT = 4175;
export const googleEndpoint = `http://127.0.0.1:${GOOGLE_PORT}`;

export const googleAccount = 'cms@project.test';
/** What the tag for the service account says. */
export const googleCode = 'code-of-the-service-account';

/** A key that only the stand-in accepts. */
export const createGoogleKey = () =>
	JSON.stringify({
		client_email: googleAccount,
		token_uri: `${googleEndpoint}/token`,
		private_key: generateKeyPairSync('rsa', {
			modulusLength: 2048,
			privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
			publicKeyEncoding: { type: 'spki', format: 'pem' }
		}).privateKey
	});

/** Stands in for Google. */
export async function openGoogle(site: string) {
	let submitted = false;
	/** What the numbers wait for. */
	let held: Promise<void> | undefined;

	const answer = async (method: string, url: string, body: string): Promise<unknown> => {
		if (url === '/token') return { access_token: 'token' };
		if (url === '/siteVerification/v1/token') {
			return { token: `<meta name="google-site-verification" content="${googleCode}" />` };
		}
		if (url.startsWith('/siteVerification/v1/webResource')) {
			const home = await (await fetch(`${site}/`)).text();
			return home.includes(`content="${googleCode}"`) ? { id: site } : undefined;
		}
		if (method === 'PUT' && /\/sites\/[^/]+$/.test(url)) return { added: true };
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
			const send = async () => {
				const result = await answer(request.method ?? 'GET', request.url ?? '', body);
				const missing = url.pathname.startsWith('/siteVerification/') ? 400 : 404;
				response.writeHead(result ? 200 : missing, { 'content-type': 'application/json' });
				response.end(JSON.stringify(result ?? {}));
			};
			if (held && url.pathname.endsWith('/searchAnalytics/query')) void held.then(send);
			else void send();
		});
	});
	await new Promise<void>((done, fail) => {
		server.once('error', fail);
		server.listen(GOOGLE_PORT, '127.0.0.1', done);
	});
	return {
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
