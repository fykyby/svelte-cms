import { eq } from 'drizzle-orm';
import { m } from '../../paraglide/messages.js';
import { ContentError } from '../../core/content.js';
import type { FromGoogle, SearchConnection } from '../../core/search-performance.js';
import type { Database } from '../db/index.js';
import { pages, searchVerification } from '../db/schema.js';
import type { SearchConsoleApi } from '../google/api.js';
import type { SearchConsole } from '../google/search-console.js';
import { SearchConsoleError } from '../google/send.js';
import { getPropertyDomain, getVerificationMethod } from '../google/site-verification.js';
import type { SiteSettingsService } from './site-settings.js';

export type SearchConnectionService = ReturnType<typeof createSearchConnectionService>;

/** What is needed to ask Google. */
export interface OpenConnection {
	api: SearchConsoleApi;
	account: string;
	/** What Search Console calls the site. */
	property: string;
}

/**
 * Knows whether the service account can read the numbers of this site. It has to be an owner of it,
 * which it becomes by itself once Google finds its code on the site.
 */
export function createSearchConnectionService(
	db: Database,
	google: SearchConsole | undefined,
	siteSettings: Pick<SiteSettingsService, 'getMaintenanceMessage'>,
	origin: string
) {
	/** The address of the home page, which is what Search Console calls the site. */
	const property = google?.property ?? new URL('/', origin).href;
	const method = getVerificationMethod(property);

	/** Undefined if it is for another account or site, such as in a copy of the database. */
	async function findVerification() {
		if (!google) return;
		const [row] = await db.select().from(searchVerification);
		return row?.account === google.account && row.property === property ? row : undefined;
	}

	async function save(values: { code: string | null; verifiedAt: Date | null }) {
		const row = { account: google?.account ?? '', property, ...values };
		await db
			.insert(searchVerification)
			.values(row)
			.onConflictDoUpdate({ target: searchVerification.id, set: row });
	}

	/** Google opens the home page like a visitor, and the tag is only on one from the CMS. */
	async function checkHomePage() {
		if (await siteSettings.getMaintenanceMessage()) {
			throw new ContentError(m.turn_off_maintenance_mode_first_as_google());
		}
		const [home] = await db
			.select({ published: pages.published })
			.from(pages)
			.where(eq(pages.path, '/'));
		if (!home?.published) {
			throw new ContentError(m.publish_the_home_page_first_as_google());
		}
		if (home.published.loginRequired) {
			throw new ContentError(m.google_cant_see_the_home_page_as());
		}
	}

	const explainMissing = () => {
		if (method === 'dns') {
			return m.google_didnt_find_the_dns_record_yet();
		}
		return isLocal(property)
			? m.google_cant_open_as_it_is_only({ property })
			: m.google_didnt_find_its_tag_on_check({ property });
	};

	return {
		/** What the admin panel shows. */
		async get(): Promise<SearchConnection> {
			return {
				account: google?.account,
				property,
				method,
				isVerified: !!(await findVerification())?.verifiedAt
			};
		},

		/** Undefined until the site is verified. */
		async open(): Promise<OpenConnection | undefined> {
			if (!google || !(await findVerification())?.verifiedAt) return;
			return { api: google.api, account: google.account, property };
		},

		/** The code in the tag on the home page. It has to stay there, or Google takes the access away. */
		async getTagCode(): Promise<string | undefined> {
			return (await findVerification())?.code ?? undefined;
		},

		/** The DNS record that Google looks for, for a whole domain. */
		async getDnsRecord(): Promise<FromGoogle<{ domain: string; value: string }>> {
			if (!google || method !== 'dns') return { problem: m.this_site_needs_no_dns_record() };
			try {
				const value = await google.verification.getCode(property);
				return { data: { domain: getPropertyDomain(property), value } };
			} catch (error) {
				if (!(error instanceof SearchConsoleError)) throw error;
				return { problem: error.message };
			}
		},

		/** Makes the service account an owner of the site, so that it can read its numbers. */
		async verify(): Promise<void> {
			if (!google) throw new ContentError(m.the_app_has_no_key_of_a());
			try {
				if (method === 'tag') {
					await checkHomePage();
					const code = await google.verification.getCode(property);
					const known = await findVerification();
					// It has to be on the home page before Google looks for it.
					if (known?.code !== code) await save({ code, verifiedAt: null });
				}
				if (!(await google.verification.verify(property))) throw new ContentError(explainMissing());
				await google.api.addSite(property);
				const code = (await findVerification())?.code ?? null;
				await save({ code, verifiedAt: new Date() });
			} catch (error) {
				if (error instanceof SearchConsoleError) throw new ContentError(error.message);
				throw error;
			}
		}
	};
}

const isLocal = (address: string) =>
	/^(localhost|127\.0\.0\.1|\[::1\]|.+\.(localhost|local|test))$/.test(new URL(address).hostname);
