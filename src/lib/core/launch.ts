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
	if (LOCAL.test(hostname)) return 'only works on a computer or network of your own';
	if (TEST.test(hostname)) return 'looks like the address of a test site';
	if (protocol !== 'https:') return "isn't secure: it should start with https://";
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
	const pages = { href: PAGES_PATH, label: 'Pages' };
	const seoSettings = { href: SEO_SETTINGS_PATH, label: 'SEO Settings' };

	return [
		check(
			'Address',
			!problem,
			`Search engines and shared links get ${origin}`,
			`Search engines and shared links get ${origin}, which ${problem}. It is set in the app's code`
		),
		check('Home Page', hasHomePage, 'It is live', 'No page is live at /', pages),
		check(
			'Maintenance Mode',
			!maintenance.enabled,
			'Off: visitors see the site',
			'On: visitors only get a message'
		),
		check(
			'Search Engines',
			indexed,
			'They can list the site',
			'The whole site is hidden from them',
			seoSettings
		),
		check(
			'Identity',
			!!identity.name,
			`The site is called ${identity.name}`,
			'Search engines and shared links have no name for the site',
			seoSettings
		),
		check(
			'Not Found Page',
			!!notFoundPage && notFoundPage.status !== 'draft',
			`Visitors get ${notFoundPage?.path} for addresses that lead nowhere`,
			notFoundPage
				? `${notFoundPage.path} isn't used until it is published`
				: 'Visitors get a simple built-in page for addresses that lead nowhere'
		),
		check(
			'Error Page',
			!!errorPage && errorPage.status !== 'draft',
			`Visitors get ${errorPage?.path} when something goes wrong`,
			errorPage
				? `${errorPage.path} isn't used until it is published`
				: 'Visitors get a simple built-in page when something goes wrong'
		),
		check(
			'Favicon',
			!!favicon,
			'One is chosen',
			'None is chosen: browsers show the icon of the app, if it has one'
		),
		check(
			'Sharing Image',
			!!shareImage,
			'One is chosen',
			'None is chosen: links to pages without an image are shown without one',
			seoSettings
		)
	];
}
