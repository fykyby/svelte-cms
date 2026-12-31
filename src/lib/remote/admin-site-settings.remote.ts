import { form, query } from '$app/server';
import {
	saveFaviconSchema,
	saveMaintenanceSchema,
	saveNotFoundPageSchema
} from '../core/site-settings.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireAdmin, requireEditor } from '../server/guard.js';
import { getSiteIcons } from './pages.remote.js';

export const getSiteSettings = query(async () => {
	await requireAdmin();
	return (await getServices()).siteSettings.get();
});

/** Whether visitors get the maintenance message. For editors too, as their admin panel says so. */
export const isInMaintenance = query(async () => {
	await requireEditor();
	return !!(await (await getServices()).siteSettings.getMaintenanceMessage());
});

/** Changes the maintenance message, and turns it on or off. Works at once. */
export const saveMaintenance = form(saveMaintenanceSchema, async (maintenance) => {
	await requireAdmin();
	await (await getServices()).siteSettings.setMaintenance(maintenance);
	await Promise.all([getSiteSettings().refresh(), isInMaintenance().refresh()]);
	return maintenance;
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
