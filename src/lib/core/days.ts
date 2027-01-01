/** By time zone. Creating one takes far longer than using it, and a page can need many days. */
const formatters = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string): Intl.DateTimeFormat {
	let formatter = formatters.get(timeZone);
	if (!formatter) {
		formatter = new Intl.DateTimeFormat('en', {
			timeZone,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit'
		});
		formatters.set(timeZone, formatter);
	}
	return formatter;
}

/** The day it is somewhere at a moment, like `2026-05-31`. */
export function toDay(moment: Date, timeZone = 'UTC'): string {
	const parts = getFormatter(timeZone).formatToParts(moment);
	const find = (type: Intl.DateTimeFormatPartTypes) =>
		parts.find((part) => part.type === type)?.value ?? '';

	return `${find('year').padStart(4, '0')}-${find('month')}-${find('day')}`;
}
