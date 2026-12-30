import type { Locator } from '@playwright/test';

/** The input for an address in a link field. Only there once someone chose to type one. */
export const linkInput = (within: Locator, label = 'Link') =>
	within.getByRole('textbox', { name: `${label}: address` });

/** Types an address in an empty link field, instead of choosing a page. */
export async function typeLink(within: Locator, address: string, label = 'Link') {
	await within.getByRole('button', { name: `Enter address for ${label}` }).click();
	await linkInput(within, label).fill(address);
}
