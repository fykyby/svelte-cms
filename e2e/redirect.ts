import { expect, type Page } from '@playwright/test';

/** Declines the redirect that is offered after a live page or item was unpublished or deleted. */
export async function skipRedirect(page: Page): Promise<void> {
	const offer = page.getByRole('dialog', { name: 'Redirect the old path?' });
	await offer.getByRole('button', { name: 'No redirect' }).click();
	await expect(offer).toBeHidden();
}
