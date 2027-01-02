import { MEDIA_FILES_PATH } from '../../core/media.js';
import type { MediaService } from '../services/media.js';
import { CACHE_CONTROL } from './storage.js';

/** Exact, so that nothing outside the media library can be read. */
const PATH =
	/^(?:(?:public|private)\/)?[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\/[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)?$/;

export function isMediaRequest(url: URL): boolean {
	return url.pathname.startsWith(`${MEDIA_FILES_PATH}/`);
}

interface Visit {
	/** Says who asks, for a file that isn't public. */
	findUser: Parameters<MediaService['read']>[1];
	/** Where to log in, for a file that needs it. Undefined if visitors can't. */
	signInUrl?: string;
	/** Whether the app made this address for someone, who may not be logged in. */
	isSigned?: boolean;
}

/** Answers a request for a file. Most are public, like the pages that link to them. */
export async function serveMedia(
	{ method, url }: { method: string; url: URL },
	media: Pick<MediaService, 'read'>,
	{ findUser, signInUrl, isSigned }: Visit
): Promise<Response> {
	if (method !== 'GET' && method !== 'HEAD') {
		return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
	}

	const path = url.pathname.slice(MEDIA_FILES_PATH.length + 1);
	const file = PATH.test(path) ? await media.read(path, findUser, isSigned) : undefined;
	if (!file || ('loginRequired' in file && !signInUrl)) {
		return new Response('File not found', { status: 404 });
	}
	if ('loginRequired' in file) {
		return new Response(null, {
			status: 302,
			headers: { location: signInUrl ?? '', 'cache-control': 'private, no-store' }
		});
	}
	if ('redirect' in file) {
		return new Response(null, {
			status: 302,
			headers: { location: file.redirect, 'cache-control': 'no-cache' }
		});
	}

	const headers = new Headers({
		'content-type': file.contentType,
		// Downloads keep their address when the file is replaced.
		'cache-control': file.private
			? 'private, no-store'
			: file.immutable
				? CACHE_CONTROL
				: 'no-cache',
		// Uploads can contain scripts. These keep browsers from running them as part of the site.
		'content-security-policy': "default-src 'none'; sandbox",
		'x-content-type-options': 'nosniff'
	});
	if (file.contentDisposition) headers.set('content-disposition', file.contentDisposition);
	if (file.size !== undefined) headers.set('content-length', String(file.size));

	if (method === 'HEAD') {
		await file.body.cancel();
		return new Response(null, { headers });
	}
	return new Response(file.body, { headers });
}
