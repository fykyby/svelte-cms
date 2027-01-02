import { m } from '../paraglide/messages.js';
import { toLabel, type Label } from './labels.js';
import type { Field } from './fields.js';
import type { LoadedItems } from './items.js';

/** The kinds of fields that can be turned into text, and what a format gets for them. */
interface FormatValues {
	text: string;
	textarea: string;
	link: string;
	bool: boolean;
	number: number;
	/** Like `2026-05-31`. */
	date: string;
	/** Like `09:30`. */
	time: string;
	select: string;
}

type FormatKind = keyof FormatValues;

interface FormatOptions<Kind extends FormatKind> {
	/** Saved with the content, so changing it disconnects the fields that use it. */
	name: string;
	/** Shown in the admin panel. */
	label: Label;
	/** The kind of field it is for. */
	kind: Kind;
	/** Never called for an empty field. */
	show(value: FormatValues[Kind]): string;
}

/** Turns the value of one kind of field into text. */
export interface Format {
	name: string;
	label: Label;
	kind: FormatKind;
	show: (value: unknown) => string;
}

/** A way to show a value in a text field that is connected to it. List it in the config. */
export function defineFormat<Kind extends FormatKind>(options: FormatOptions<Kind>): Format {
	// `applyFormat` only calls it with the value of a field of its kind.
	return { ...options, show: (value) => options.show(value as FormatValues[Kind]) };
}

/** Saved dates and times have no time zone, so they are read and shown in the same one. */
const toDate = (day: string, time = '00:00') => new Date(`${day}T${time}:00Z`);

const DATE_STYLES: [name: string, options: Intl.DateTimeFormatOptions][] = [
	['date-long', { dateStyle: 'long' }],
	['date-medium', { dateStyle: 'medium' }],
	['date-short', { dateStyle: 'short' }],
	['date-month', { month: 'long', year: 'numeric' }]
];

const builtIn = new Map<string, Format[]>();

/** The formats that every site has. Those with a language are named by an example. */
function getBuiltIn(locale: string): Format[] {
	const known = builtIn.get(locale);
	if (known) return known;

	const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone: 'UTC' });
	const showTime = (value: string) => time.format(toDate('2026-01-15', value));
	const number = new Intl.NumberFormat(locale);

	const formats = [
		...DATE_STYLES.map(([name, options]) => {
			const day = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
			const show = (value: string) => day.format(toDate(value));
			return defineFormat({ name, label: show('2026-01-15'), kind: 'date', show });
		}),
		defineFormat({ name: 'time', label: showTime('09:30'), kind: 'time', show: showTime }),
		defineFormat({
			name: 'number',
			label: number.format(1234.5),
			kind: 'number',
			show: (value) => number.format(value)
		}),
		defineFormat({ name: 'option', label: m.text, kind: 'select', show: toLabel })
	];
	builtIn.set(locale, formats);
	return formats;
}

/** All formats of a site: the built-in ones in its language, then its own. */
export function getFormats({
	locale = 'en',
	formats = []
}: {
	locale?: string;
	formats?: Format[];
}): Format[] {
	return [...getBuiltIn(locale), ...formats];
}

/** Shows the saved value of a field as text. A mistake in an app's format must not break a page. */
export function applyFormat(
	format: Format,
	field: Field,
	saved: unknown,
	loaded?: LoadedItems
): string {
	const value = field.show(saved, new Map(), loaded);
	if (value === undefined || value === '') return '';

	try {
		return format.show(value);
	} catch (error) {
		console.error(`The format "${format.name}" failed`, error);
		return '';
	}
}
