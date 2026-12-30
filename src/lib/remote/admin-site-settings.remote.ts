import { form, query } from '$app/server';
import { saveNotFoundPageSchema } from '../core/site-settings.js';
import { getServices } from '../server/context.js';
import { orInvalid } from '../server/form-issues.js';
import { requireAdmin } from '../server/guard.js';

export const getSiteSettings = query(async () => {
	await requireAdmin();
	return (await getServices()).siteSettings.get();
});

/** Chooses the page for addresses that lead nowhere. Works at once. */
export const saveNotFoundPage = form(saveNotFoundPageSchema, async ({ page }) => {
	await requireAdmin();
	await orInvalid((await getServices()).siteSettings.setNotFoundPage(page || null));
	await getSiteSettings().refresh();
	return { page };
});
