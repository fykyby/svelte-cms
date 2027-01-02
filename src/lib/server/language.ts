import { getRequestEvent } from '$app/server';
import type { Cookies, RequestEvent } from '@sveltejs/kit';
import {
	DEFAULT_LANGUAGE,
	isLanguage,
	LANGUAGE_COOKIE,
	readAcceptedLanguage,
	type Language
} from '../core/language.js';
import { overwriteGetLocale } from '../paraglide/runtime.js';

// Each request has its own, so nothing can keep it in a variable. Visitors don't get the cookie, so
// what they see doesn't depend on the language of the admin panel.
overwriteGetLocale(() => {
	let event: RequestEvent;
	try {
		event = getRequestEvent();
	} catch {
		// Such as in a script.
		return DEFAULT_LANGUAGE;
	}
	return readLanguageCookie(event.cookies) ?? DEFAULT_LANGUAGE;
});

function readLanguageCookie(cookies: Cookies): Language | undefined {
	const saved = cookies.get(LANGUAGE_COOKIE);
	return isLanguage(saved) ? saved : undefined;
}

/** Chooses the language for the rest of the request, and for what this browser asks for next. */
export function setLanguage(cookies: Cookies, language: Language): void {
	if (readLanguageCookie(cookies) === language) return;
	cookies.set(LANGUAGE_COOKIE, language, {
		path: '/',
		// The browser has to read it too.
		httpOnly: false,
		sameSite: 'lax',
		maxAge: 60 * 60 * 24 * 365
	});
}

/** The one that someone chose, then the one this browser had before, then its own. */
export function prepareLanguage({ cookies, request }: RequestEvent, chosen?: Language): void {
	setLanguage(
		cookies,
		chosen ??
			readLanguageCookie(cookies) ??
			readAcceptedLanguage(request.headers.get('accept-language')) ??
			DEFAULT_LANGUAGE
	);
}
