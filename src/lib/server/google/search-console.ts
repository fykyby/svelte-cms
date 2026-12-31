import type { SearchConsoleApi } from './api.js';
import { createGoogleLogin, type GoogleLogin, type GoogleLoginOptions } from './login.js';
import { openWithKey } from './service-account.js';

export interface ServiceAccountOptions {
	/**
	 * The JSON key of a service account in Google Cloud, as text. Add the email of the account as a
	 * user of the property in Search Console, with full permission.
	 */
	key: string;
	/**
	 * What the site is called in Search Console: `sc-domain:example.com`, or an address like
	 * `https://example.com/`. Defaults to the address of the site.
	 */
	property?: string;
	/** Where to send requests instead of Google. For tests. */
	endpoint?: string;
}

export type SearchConsoleOptions = GoogleLoginOptions | ServiceAccountOptions;

export type SearchConsole =
	| { kind: 'login'; login: GoogleLogin }
	| { kind: 'key'; account: string; property?: string; api: SearchConsoleApi };

/**
 * Shows the numbers of Google Search Console in the admin panel. With the ID and secret of an OAuth
 * client, an admin connects their Google account there. A service account works without that.
 */
export function searchConsole(options: SearchConsoleOptions): SearchConsole {
	if ('key' in options) {
		const { key, property, endpoint } = options;
		return { kind: 'key', property, ...openWithKey(key, endpoint) };
	}
	return { kind: 'login', login: createGoogleLogin(options) };
}
