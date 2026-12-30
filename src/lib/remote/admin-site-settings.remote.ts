import { form, query } from '$app/server';
import { saveFaviconSchema, saveNotFoundPageSchema } from '../core/site-settings.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireAdmin } from '../server/guard.js';
import { getSiteIcons } from './pages.remote.js';

export const getSiteSettings = query(async () => {
	await requireAdmin();
	return (await getServices()).siteSettings.get();
});

/** Chooses the image that the icons of the site are made from. */
export const saveFavicon = form(saveFaviconSchema, async ({ image }) => {
	await requireAdmin();
	await orInvalid((await getServices()).siteSettings.setFavicon(image || null));
	await Promise.all([getSiteSettings().refresh(), getSiteIcons().refresh()]);
	return { image };
});

/** Chooses the page for addresses that lead nowhere. Works at once. */
export const saveNotFoundPage = form(saveNotFoundPageSchema, async ({ page }) => {
	await requireAdmin();
	await orInvalid((await getServices()).siteSettings.setNotFoundPage(page || null));
	await getSiteSettings().refresh();
	return { page };
});
