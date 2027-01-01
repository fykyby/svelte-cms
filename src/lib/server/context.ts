import { getRequestEvent } from '$app/server';
import type { Services } from './cms.js';

/** A symbol, so it can't clash with what the app keeps in `locals`. */
const KEY = Symbol.for('@fykyby/svelte-cms/services');

const REDIRECTED = Symbol.for('@fykyby/svelte-cms/redirected');

const NOT_FOUND = Symbol.for('@fykyby/svelte-cms/not-found');

const GONE = Symbol.for('@fykyby/svelte-cms/gone');

const LOGIN_REQUIRED = Symbol.for('@fykyby/svelte-cms/login-required');

const MAINTENANCE = Symbol.for('@fykyby/svelte-cms/maintenance');

const CACHEABLE = Symbol.for('@fykyby/svelte-cms/cacheable');

type Locals = {
	[KEY]?: () => Promise<Services>;
	[REDIRECTED]?: boolean;
	[NOT_FOUND]?: 404 | 410;
	[GONE]?: boolean;
	[LOGIN_REQUIRED]?: boolean;
	[MAINTENANCE]?: boolean;
	[CACHEABLE]?: boolean;
};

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

/**
 * Notes that this request gets the page for addresses that lead nowhere, for the `handle` hook. The
 * status is 410 for what is gone for good.
 */
export function markNotFound(status: 404 | 410 = 404): void {
	(getRequestEvent().locals as Locals)[NOT_FOUND] = status;
}

/** Undefined if there is something at the address. */
export function getNotFoundStatus(locals: object): 404 | 410 | undefined {
	return (locals as Locals)[NOT_FOUND];
}

/** Notes that this address is gone for good, although there may be a page at its path. */
export function markGone(locals: object): void {
	(locals as Locals)[GONE] = true;
}

export function isGone(locals: object): boolean {
	return !!(locals as Locals)[GONE];
}

/** Notes that the answer depends on who is logged in, for the `handle` hook. */
export function markLoginRequired(): void {
	(getRequestEvent().locals as Locals)[LOGIN_REQUIRED] = true;
}

export function isLoginRequired(locals: object): boolean {
	return !!(locals as Locals)[LOGIN_REQUIRED];
}

/** Notes that this request gets the maintenance message instead of a page, for the `handle` hook. */
export function markMaintenance(): void {
	(getRequestEvent().locals as Locals)[MAINTENANCE] = true;
}

export function isMaintenance(locals: object): boolean {
	return !!(locals as Locals)[MAINTENANCE];
}

/** Notes that this request gets a page that may be kept for other visitors, for the `handle` hook. */
export function markCacheable(): void {
	(getRequestEvent().locals as Locals)[CACHEABLE] = true;
}

export function isCacheable(locals: object): boolean {
	return !!(locals as Locals)[CACHEABLE];
}
