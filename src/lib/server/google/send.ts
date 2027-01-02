import { m } from '../../paraglide/messages.js';

const TIMEOUT_MS = 15_000;

/** Says what is wrong in a way that editors can read. */
export class SearchConsoleError extends Error {
	override name = 'SearchConsoleError';
}

export async function send(url: string, init: RequestInit): Promise<Response> {
	try {
		return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
	} catch (error) {
		console.error("The CMS couldn't reach Google", error);
		throw new SearchConsoleError(m.google_cant_be_reached_now_try_again());
	}
}

/** Logs what Google said, and returns it. */
export async function report(response: Response): Promise<string> {
	const details = (await response.text().catch(() => '')).slice(0, 500);
	console.error(`Google refused a request: ${response.status} ${details}`);
	return details;
}
