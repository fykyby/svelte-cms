import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { localFiles } from './local-files.js';
import { s3 } from './s3.js';
import { serveMedia } from './serve.js';
import type { MediaStorage } from './storage.js';

const ID = '0b9f6f0e-6a53-4b6c-9d0a-0f4b7a3e2c11';
const FILE = new Uint8Array([1, 2, 3]);
const WEBP = { contentType: 'image/webp' };

async function checkStorage(storage: MediaStorage) {
	const read = async (key: string) => {
		const file = await storage.get(key);
		return file && new Uint8Array(await new Response(file).arrayBuffer());
	};

	expect(await read(`${ID}/320.webp`)).toBeUndefined();
	await storage.put(`${ID}/320.webp`, FILE, WEBP);
	await storage.put(`${ID}/640.webp`, FILE, WEBP);
	expect(await read(`${ID}/320.webp`)).toEqual(FILE);

	await storage.delete([`${ID}/320.webp`, `${ID}/1280.webp`]);
	expect(await read(`${ID}/320.webp`)).toBeUndefined();
	expect(await read(`${ID}/640.webp`)).toEqual(FILE);
}

describe('localFiles', () => {
	let directory: string;
	beforeAll(async () => {
		directory = await mkdtemp(join(tmpdir(), 'svelte-cms-'));
	});
	afterAll(() => rm(directory, { recursive: true }));

	it('saves, reads and deletes files', async () => {
		const storage = localFiles(directory);
		await checkStorage(storage);

		await storage.delete([`${ID}/640.webp`]);
		expect(await readdir(directory)).toEqual([]);
	});

	it('leaves other files in a folder alone', async () => {
		const storage = localFiles(directory);
		await storage.put(`${ID}/320.webp`, FILE, WEBP);
		await writeFile(join(directory, ID, 'other.txt'), '');

		await storage.delete([`${ID}/320.webp`]);
		expect(await readdir(join(directory, ID))).toEqual(['other.txt']);
	});
});

describe('s3', () => {
	/** Stands in for S3: keeps files in memory and remembers the requests. */
	const files = new Map<string, Buffer>();
	const requests: IncomingMessage[] = [];
	let server: Server;
	let endpoint: string;

	beforeAll(async () => {
		server = createServer((request, response) => {
			const chunks: Buffer[] = [];
			const path = request.url ?? '';
			requests.push(request);
			request.on('data', (chunk: Buffer) => chunks.push(chunk));
			request.on('end', () => {
				if (path.startsWith('/refused/')) return response.writeHead(403).end('AccessDenied');
				if (request.method === 'PUT') files.set(path, Buffer.concat(chunks));
				if (request.method === 'DELETE') files.delete(path);
				const file = files.get(path);
				if (request.method === 'GET' && !file) return response.writeHead(404).end();
				response.end(request.method === 'GET' ? file : undefined);
			});
		});
		await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
		endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
	});
	afterAll(() => new Promise((done) => server.close(done)));

	const options = { bucket: 'images', accessKeyId: 'key', secretAccessKey: 'secret' };

	it('saves, reads and deletes files with signed requests', async () => {
		await checkStorage(s3({ ...options, endpoint, region: 'auto', prefix: '/site/' }));

		expect([...files.keys()]).toEqual([`/images/site/${ID}/640.webp`]);
		for (const { headers } of requests) {
			expect(headers.authorization).toMatch(
				/^AWS4-HMAC-SHA256 Credential=key\/\d{8}\/auto\/s3\/aws4_request, .*Signature=[\da-f]{64}$/
			);
		}
		expect(requests.find(({ method }) => method === 'PUT')?.headers).toMatchObject({
			'content-type': 'image/webp',
			'cache-control': 'public, max-age=31536000, immutable'
		});
	});

	it('tells S3 which files are downloads', async () => {
		const headers = {
			contentType: 'text/html',
			contentDisposition: 'attachment; filename="a.html"'
		};
		await s3({ ...options, endpoint }).put(`${ID}/a.html`, FILE, headers);
		expect(requests.at(-1)?.headers).toMatchObject({
			'content-type': 'text/html',
			'content-disposition': 'attachment; filename="a.html"'
		});
	});

	it('keeps private files in a bucket of their own, and never lets them be cached', async () => {
		const storage = s3({ ...options, endpoint, privateBucket: 'secrets', prefix: 'site' });
		await storage.put(`private/${ID}/320.webp`, FILE, WEBP);
		expect(requests.at(-1)?.url).toBe(`/secrets/site/private/${ID}/320.webp`);
		expect(requests.at(-1)?.headers['cache-control']).toBe('private, no-store');
		expect(await storage.get(`private/${ID}/320.webp`)).toBeDefined();
		await storage.delete([`private/${ID}/320.webp`]);
		expect(files.has(`/secrets/site/private/${ID}/320.webp`)).toBe(false);

		await storage.put(`public/${ID}/320.webp`, FILE, WEBP);
		expect(requests.at(-1)?.url).toBe(`/images/site/public/${ID}/320.webp`);
	});

	it('says why something failed', async () => {
		const storage = s3({ ...options, bucket: 'refused', endpoint });
		await expect(storage.put(`${ID}/320.webp`, FILE, WEBP)).rejects.toThrow('403 AccessDenied');
		await expect(storage.get(`${ID}/320.webp`)).rejects.toThrow('403 AccessDenied');
	});

	it('only gives public addresses if there is one', () => {
		expect(s3(options)).toHaveProperty('publicUrl', undefined);
		const storage = s3({ ...options, prefix: 'site', publicUrl: 'https://cdn.example.com/' });
		expect(storage.publicUrl?.(`${ID}/320.webp`)).toBe(
			`https://cdn.example.com/site/${ID}/320.webp`
		);
	});

	it('refuses to start without credentials', () => {
		expect(() => s3({ ...options, secretAccessKey: '' })).toThrow('`secretAccessKey` is empty');
	});
});

describe('serveMedia', () => {
	const read = vi.fn((key: string) =>
		Promise.resolve(
			key.includes(ID)
				? {
						body: new Blob([FILE]).stream(),
						contentType: 'text/html',
						contentDisposition: 'attachment',
						size: 3,
						immutable: true
					}
				: undefined
		)
	);
	const nobody = { findUser: () => Promise.resolve(undefined) };
	const open = (path: string, method = 'GET') =>
		serveMedia({ method, url: new URL(`http://site.test/_/media/${path}`) }, { read }, nobody);

	it('serves a file that browsers can keep', async () => {
		const response = await open(`${ID}/320.webp`);
		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toBe('text/html');
		expect(response.headers.get('content-length')).toBe('3');
		expect(response.headers.get('content-disposition')).toBe('attachment');
		expect(response.headers.get('content-security-policy')).toContain('sandbox');
		expect(response.headers.get('x-content-type-options')).toBe('nosniff');
		expect(response.headers.get('cache-control')).toContain('immutable');
		expect(new Uint8Array(await response.arrayBuffer())).toEqual(FILE);
	});

	it('looks for images in both folders', async () => {
		for (const folder of ['public', 'private']) {
			expect((await open(`${folder}/${ID}/320.webp`)).status).toBe(200);
		}
	});

	it('checks for a replaced file on every download', async () => {
		read.mockResolvedValueOnce({
			body: new Blob([FILE]).stream(),
			contentType: 'text/html',
			contentDisposition: 'attachment',
			size: 3,
			immutable: false
		});
		const response = await open(`${ID}/a.html`);
		expect(response.headers.get('cache-control')).toBe('no-cache');
	});

	it('sends visitors to the storage if it has the download', async () => {
		const redirecting = {
			read: () => Promise.resolve({ redirect: 'https://cdn.example.com/a.pdf' })
		};
		const url = new URL(`http://site.test/_/media/${ID}/a.pdf`);
		const response = await serveMedia({ method: 'GET', url }, redirecting, nobody);
		expect(response.status).toBe(302);
		expect(response.headers.get('location')).toBe('https://cdn.example.com/a.pdf');
		expect(response.headers.get('cache-control')).toBe('no-cache');
	});

	it.each([
		'',
		`${ID}`,
		`${ID}/320.webp/`,
		`${ID}/..%2f..%2f.env`,
		`..%2f${ID}/320.webp`,
		'%2e%2e/%2e%2e/package.json',
		`private/${ID}/..%2f320.webp`,
		`private/`,
		`other/${ID}/320.webp`,
		`public/private/${ID}/320.webp`,
		`${ID}/.env`,
		`${ID}/a..b`,
		`${ID}/a.b.c`
	])('never looks for "%s"', async (path) => {
		read.mockClear();
		expect((await open(path)).status).toBe(404);
		expect(read).not.toHaveBeenCalled();
	});

	it('refuses to change anything', async () => {
		expect((await open(`${ID}/320.webp`, 'DELETE')).status).toBe(405);
	});
});
