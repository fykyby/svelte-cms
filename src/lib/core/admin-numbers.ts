import { getLanguage } from './language.js';

/** A number as the admin panel shows it, such as `12,345`. With as many `digits` after the point. */
export const showNumber = (number: number, digits?: number): string =>
	number.toLocaleString(getLanguage(), {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits
	});
