import { getRequestEvent } from '$app/server';
import type { OpenedPage } from './services/seo.js';

/**
 * Opens a page of the site, which doesn't leave the server: like a visitor, or with the session of
 * this request.
 */
export async function openPage(path: string, as: 'visitor' | 'editor'): Promise<OpenedPage> {
	const response = await getRequestEvent().fetch(encodeURI(path), {
		credentials: as === 'visitor' ? 'omit' : 'same-origin',
		headers: { accept: 'text/html' },
		redirect: 'manual'
	});
	const isPage = !!response.headers.get('content-type')?.startsWith('text/html');
	return { status: response.status, html: isPage ? await response.text() : '' };
}
