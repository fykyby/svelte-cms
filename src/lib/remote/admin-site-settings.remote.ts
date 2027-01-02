import { form, query } from '$app/server';
import { checkLaunch } from '../core/launch.js';
import {
	saveSiteImageSchema,
	saveHomeLabelSchema,
	saveIndexedSchema,
	saveMaintenanceSchema,
	savePageChoiceSchema,
	saveAiTrainingSchema,
	saveVerificationSchema,
	type SiteStatus
} from '../core/site-settings.js';
import { savePageCacheSchema, type PageCacheInfo } from '../core/page-cache.js';
import { saveLocationsSchema } from '../core/locations.js';
import { readProfiles, saveIdentitySchema } from '../core/site-identity.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireEditor, requirePermission } from '../server/guard.js';
import { getLocations, getSiteIcons } from './pages.remote.js';

export const getSiteSettings = query(async () => {
	await requirePermission('site-settings.edit', 'seo-settings.edit');
	return (await getServices()).siteSettings.get();
});

/** What to look at before the site goes live. */
export const getLaunchChecks = query(async () => {
	await requirePermission('site-settings.edit');
	const { pages, searchEngines, siteSettings } = await getServices();
	const [settings, hasHomePage] = await Promise.all([siteSettings.get(), pages.isLive('/')]);
	return checkLaunch({ origin: new URL(searchEngines.toUrl('/')).origin, settings, hasHomePage });
});

/** What this server keeps of pages, or null if the app turned that off. */
export const getPageCacheInfo = query(async (): Promise<PageCacheInfo | null> => {
	await requirePermission('site-settings.edit');
	const { pageCache } = await getServices();
	return pageCache.isAvailable ? pageCache.getInfo() : null;
});

/** Whether the app lets the server keep pages. For editors too, who can exclude a page. */
export const hasPageCache = query(async () => {
	await requireEditor();
	return (await getServices()).pageCache.isAvailable;
});

/** Turns the page cache on or off, and says how long it can keep a page. Works at once. */
export const savePageCache = form(savePageCacheSchema, async (settings) => {
	await requirePermission('site-settings.edit');
	await (await getServices()).pageCache.save(settings);
	await Promise.all([getSiteSettings().refresh(), getPageCacheInfo().refresh()]);
	return settings;
});

/** Throws out every page that is kept, on all servers. */
export const clearPageCache = form(async () => {
	await requirePermission('site-settings.edit');
	await (await getServices()).pageCache.clear();
	await getPageCacheInfo().refresh();
	return { cleared: true };
});

/** What is unusual about the whole site. For editors too, as their admin panel says so. */
export const getSiteStatus = query(async (): Promise<SiteStatus> => {
	await requireEditor();
	const { maintenance, indexed } = await (await getServices()).siteSettings.get();
	return { maintenance: maintenance.enabled, indexed };
});

/** What shared links show for every page. For editors too, to see how theirs look. */
export const getSharing = query(async () => {
	await requireEditor();
	const { media, siteSettings } = await getServices();
	const { identity, shareImage } = await siteSettings.get();
	const file = shareImage ? await media.get(shareImage) : undefined;
	return { siteName: identity.name, image: file?.image };
});

/** Changes the maintenance message, and turns it on or off. Works at once. */
export const saveMaintenance = form(saveMaintenanceSchema, async (maintenance) => {
	await requirePermission('site-settings.edit');
	await (await getServices()).siteSettings.setMaintenance(maintenance);
	await Promise.all([
		getSiteSettings().refresh(),
		getSiteStatus().refresh(),
		getLaunchChecks().refresh()
	]);
	return maintenance;
});

/** Lets search engines list the site, or hides all of it from them. Works at once. */
export const saveIndexed = form(saveIndexedSchema, async ({ indexed }) => {
	await requirePermission('seo-settings.edit');
	await (await getServices()).siteSettings.setIndexed(indexed);
	await Promise.all([getSiteSettings().refresh(), getSiteStatus().refresh()]);
	return { indexed };
});

/** Chooses the image that the icons of the site are made from. */
export const saveFavicon = form(saveSiteImageSchema, async ({ image }) => {
	await requirePermission('site-settings.edit');
	await orInvalid((await getServices()).siteSettings.setFavicon(image || null));
	await Promise.all([
		getSiteSettings().refresh(),
		getSiteIcons().refresh(),
		getLaunchChecks().refresh()
	]);
	return { image };
});

/** Chooses what shared links show for pages without an image of their own. */
export const saveShareImage = form(saveSiteImageSchema, async ({ image }) => {
	await requirePermission('seo-settings.edit');
	await orInvalid((await getServices()).siteSettings.setShareImage(image || null));
	await Promise.all([getSiteSettings().refresh(), getSharing().refresh()]);
	return { image };
});

/** Says who runs the site. */
export const saveIdentity = form(saveIdentitySchema, async ({ logo, profiles, ...identity }) => {
	await requirePermission('seo-settings.edit');
	const { siteSettings } = await getServices();
	await orInvalid(
		siteSettings.setIdentity({ ...identity, profiles: readProfiles(profiles) }, logo || null)
	);
	await Promise.all([
		getSiteSettings().refresh(),
		getSharing().refresh(),
		getLocations().refresh()
	]);
	return { name: identity.name };
});

/** Says where customers can come, and when. */
export const saveLocations = form(saveLocationsSchema, async ({ locations }) => {
	await requirePermission('site-settings.edit');
	await (await getServices()).siteSettings.setLocations(locations);
	await Promise.all([getSiteSettings().refresh(), getLocations().refresh()]);
	return { count: locations.length };
});

/** Changes what breadcrumbs call the home page. */
export const saveHomeLabel = form(saveHomeLabelSchema, async ({ label }) => {
	await requirePermission('site-settings.edit');
	await (await getServices()).siteSettings.setHomeLabel(label);
	await getSiteSettings().refresh();
	return { label };
});

/** Saves the codes that show search engines whose site it is. */
export const saveVerification = form(saveVerificationSchema, async (codes) => {
	await requirePermission('seo-settings.edit');
	await (await getServices()).siteSettings.setVerification(codes);
	await getSiteSettings().refresh();
	return codes;
});

/** Asks crawlers that collect texts to train AI models to stay away, or lets them in. */
export const saveAiTraining = form(saveAiTrainingSchema, async ({ blocked }) => {
	await requirePermission('seo-settings.edit');
	await (await getServices()).siteSettings.setAiTrainingBlocked(blocked);
	await getSiteSettings().refresh();
	return { blocked };
});

/** Chooses the page for addresses that lead nowhere. Works at once. */
export const saveNotFoundPage = form(savePageChoiceSchema, async ({ page }) => {
	await requirePermission('site-settings.edit');
	await orInvalid((await getServices()).siteSettings.setNotFoundPage(page || null));
	await Promise.all([getSiteSettings().refresh(), getLaunchChecks().refresh()]);
	return { page };
});

/** Chooses the page for all other errors. Works at once. */
export const saveErrorPage = form(savePageChoiceSchema, async ({ page }) => {
	await requirePermission('site-settings.edit');
	await orInvalid((await getServices()).siteSettings.setErrorPage(page || null));
	await Promise.all([getSiteSettings().refresh(), getLaunchChecks().refresh()]);
	return { page };
});
