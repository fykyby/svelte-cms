/** The day it is somewhere at a moment, like `2026-05-31`. */
export function toDay(moment: Date, timeZone = 'UTC'): string {
	const parts = new Intl.DateTimeFormat('en', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).formatToParts(moment);
	const find = (type: Intl.DateTimeFormatPartTypes) =>
		parts.find((part) => part.type === type)?.value ?? '';

	return `${find('year').padStart(4, '0')}-${find('month')}-${find('day')}`;
}
