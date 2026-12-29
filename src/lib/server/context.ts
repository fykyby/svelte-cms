import { getRequestEvent } from '$app/server';
import type { Services } from './cms.js';

/** A symbol, so it can't clash with what the app keeps in `locals`. */
const KEY = Symbol.for('@fykyby/svelte-cms/services');

const REDIRECTED = Symbol.for('@fykyby/svelte-cms/redirected');

type Locals = { [KEY]?: () => Promise<Services>; [REDIRECTED]?: boolean };

export function provideServices(locals: object, open: () => Promise<Services>): void {
	(locals as Locals)[KEY] = open;
}

/** The CMS services for the current request. Only works in remote functions and other server code. */
export function getServices(): Promise<Services> {
	const open = (getRequestEvent().locals as Locals)[KEY];

	if (!open) {
		throw new Error('The CMS is not set up: add `createCms(…).handle` to src/hooks.server.ts');
	}

	return open();
}

/** Notes that this request is redirected by the CMS, for its `handle` hook. */
export function markRedirected(): void {
	(getRequestEvent().locals as Locals)[REDIRECTED] = true;
}

export function isRedirected(locals: object): boolean {
	return !!(locals as Locals)[REDIRECTED];
}
