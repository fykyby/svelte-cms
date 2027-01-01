import type { SearchConsoleApi } from './api.js';
import { openWithKey } from './service-account.js';
import type { SiteVerificationApi } from './site-verification.js';

export interface SearchConsoleOptions {
	/** The JSON key of a service account in Google Cloud, as text. */
	key: string;
	/**
	 * What the site is called in Search Console. Defaults to the address of the site, which the CMS
	 * verifies with a tag on the home page. `sc-domain:example.com` is for a whole domain, and needs a
	 * DNS record.
	 */
	property?: string;
	/** Where to send requests instead of Google. For tests. */
	endpoint?: string;
}

export interface SearchConsole {
	/** The email of the service account. */
	account: string;
	property?: string;
	api: SearchConsoleApi;
	verification: SiteVerificationApi;
}

/**
 * Shows the numbers of Google Search Console in the admin panel, with a service account. An admin
 * verifies the site for it there, so it doesn't have to be added in Search Console.
 */
export function searchConsole({ key, property, endpoint }: SearchConsoleOptions): SearchConsole {
	if (property && !/^(https?:\/\/[^/]+\/|sc-domain:[^/:]+$)/.test(property)) {
		throw new Error(
			'searchConsole: `property` has to be like `sc-domain:example.com` or `https://example.com/`'
		);
	}
	// An environment variable can be there but empty.
	return { property: property || undefined, ...openWithKey(key, endpoint) };
}
