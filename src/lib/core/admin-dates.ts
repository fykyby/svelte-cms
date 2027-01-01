/*
 * All dates in the admin panel look the same, like `2026-05-31`, whatever the language of the browser or
 * the site is. That is also how days are saved, so fields show them as they are. Times still follow the browser, as some count to 12 and others to 24. What visitors see has
 * formats of its own (`formats.ts`).
 */

const pad = (value: number, length = 2) => String(value).padStart(length, '0');

/** The day of a moment, where the browser is. */
export const showDate = (moment: Date): string =>
	`${pad(moment.getFullYear(), 4)}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;

/** The same with the time, like `2026-05-31, 9:30 AM`. */
export const showMoment = (moment: Date): string =>
	`${showDate(moment)}, ${moment.toLocaleTimeString(undefined, { timeStyle: 'short' })}`;
