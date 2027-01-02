import { m } from '../paraglide/messages.js';
import { PAGES_PATH, SEO_SETTINGS_PATH } from './paths.js';
import type { SiteSettings } from './site-settings.js';

/** Something that should be right before visitors come. */
export interface LaunchCheck {
	label: string;
	/** What it is now. */
	text: string;
	done: boolean;
	/** Where to change it, if that isn't with the other settings of the site. */
	elsewhere?: { href: string; label: string };
}

interface LaunchInput {
	/** The address of the site, as the app set it. */
	origin: string;
	settings: Pick<
		SiteSettings,
		'maintenance' | 'indexed' | 'notFoundPage' | 'errorPage' | 'favicon' | 'shareImage' | 'identity'
	>;
	hasHomePage: boolean;
}

const LOCAL = /^(localhost|\[.*\]|[\d.]+)$|\.(localhost|local|test|internal)$/;
/** Parts of a domain that say it is for trying things out. */
const TEST = /(^|[.-])(dev|develop|staging|stage|test|testing|preview|sandbox|demo)[.-]/;

/** What is wrong with the address of a site that visitors should find. */
export function findOriginProblem(origin: string): string | undefined {
	const { protocol, hostname } = new URL(origin);
	if (LOCAL.test(hostname)) return m.only_works_on_a_computer_or_network();
	if (TEST.test(hostname)) return m.looks_like_the_address_of_a_test();
	if (protocol !== 'https:') return m.isnt_secure_it_should_start_with_https();
}

/** What to look at before a site goes live, in the order of how much it matters. */
export function checkLaunch({ origin, settings, hasHomePage }: LaunchInput): LaunchCheck[] {
	const { maintenance, indexed, notFoundPage, errorPage, favicon, shareImage, identity } = settings;
	const problem = findOriginProblem(origin);
	const check = (
		label: string,
		done: boolean,
		right: string,
		wrong: string,
		elsewhere?: LaunchCheck['elsewhere']
	): LaunchCheck => ({ label, done, text: done ? right : wrong, elsewhere });
	const pages = { href: PAGES_PATH, label: m.pages() };
	const seoSettings = { href: SEO_SETTINGS_PATH, label: m.seo_settings() };

	return [
		check(
			m.address(),
			!problem,
			m.search_engines_and_shared_links_get({ origin }),
			m.search_engines_and_shared_links_get_which({ origin, problem: problem ?? '' })
		),
		check(m.home_page(), hasHomePage, m.it_is_live(), m.no_page_is_live_at(), pages),
		check(
			m.maintenance_mode_title(),
			!maintenance.enabled,
			m.off_visitors_see_the_site(),
			m.on_visitors_only_get_a_message()
		),
		check(
			m.search_engines(),
			indexed,
			m.they_can_list_the_site(),
			m.the_whole_site_is_hidden_from_them(),
			seoSettings
		),
		check(
			m.identity(),
			!!identity.name,
			m.the_site_is_called({ name: identity.name ?? '' }),
			m.search_engines_and_shared_links_have_no(),
			seoSettings
		),
		check(
			m.not_found_page(),
			!!notFoundPage && notFoundPage.status !== 'draft',
			m.visitors_get_for_addresses_that_lead_nowhere({ path: notFoundPage?.path ?? '' }),
			notFoundPage
				? m.isnt_used_until_it_is_published({ path: notFoundPage.path })
				: m.visitors_get_a_simple_built_in_page()
		),
		check(
			m.error_page(),
			!!errorPage && errorPage.status !== 'draft',
			m.visitors_get_when_something_goes_wrong({ path: errorPage?.path ?? '' }),
			errorPage
				? m.isnt_used_until_it_is_published({ path: errorPage.path })
				: m.visitors_get_a_simple_built_in_page_when()
		),
		check(m.favicon(), !!favicon, m.one_is_chosen(), m.none_is_chosen_browsers_show_the_icon()),
		check(
			m.sharing_image(),
			!!shareImage,
			m.one_is_chosen(),
			m.none_is_chosen_links_to_pages_without(),
			seoSettings
		)
	];
}
