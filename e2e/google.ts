import { generateKeyPairSync } from 'node:crypto';
import { createServer } from 'node:http';

/** The app under test asks for the numbers of Search Console here. */
export const GOOGLE_PORT = 4175;
export const googleEndpoint = `http://127.0.0.1:${GOOGLE_PORT}`;

/** The key of a service account that only works here. */
export function createGoogleKey(): string {
	const { privateKey } = generateKeyPairSync('rsa', {
		modulusLength: 2048,
		privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
		publicKeyEncoding: { type: 'spki', format: 'pem' }
	});
	return JSON.stringify({
		client_email: 'cms@project.test',
		private_key: privateKey,
		token_uri: `${googleEndpoint}/token`
	});
}

/** Stands in for Google. */
export async function openGoogle(site: string) {
	let submitted = false;

	const answer = (method: string, url: string, body: string): unknown => {
		if (url === '/token') return { access_token: 'token' };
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
			const result = answer(request.method ?? 'GET', request.url ?? '', body);
			response.writeHead(result ? 200 : 404, { 'content-type': 'application/json' });
			response.end(JSON.stringify(result ?? {}));
		});
	});
	await new Promise<void>((done, fail) => {
		server.once('error', fail);
		server.listen(GOOGLE_PORT, '127.0.0.1', done);
	});
	return {
		close: () =>
			new Promise<void>((done) => {
				server.close(() => done());
				server.closeAllConnections();
			})
	};
}
