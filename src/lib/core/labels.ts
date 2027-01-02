import { getLanguage, DEFAULT_LANGUAGE, type Language } from './language.js';
import { m } from '../paraglide/messages.js';

/**
 * What something is called in the admin panel: a text for every language, or one for each, like
 * `{ en: 'Posts', pl: 'Wpisy' }`. A language that is left out gets the English text, and without that
 * a label made from the name in code. The CMS's own labels are functions.
 */
export type Label = string | Partial<Record<Language, string>> | (() => string);

interface Named {
	name: string;
	label: Label;
}

/** Turns a name from code into a label: `siteName` into `Site name`. */
export function toLabel(name: string): string {
	const words = name
		.replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
		.replace(/[-_]+/g, ' ')
		.trim()
		.toLowerCase();

	return words.charAt(0).toUpperCase() + words.slice(1);
}

function showLabel(label: Label | undefined, name: string): string {
	if (typeof label === 'function') return label();
	if (typeof label === 'string') return label;
	return label?.[getLanguage()] ?? label?.[DEFAULT_LANGUAGE] ?? toLabel(name);
}

/** What a block, layout, collection or format is called. */
export const getLabel = ({ name, label }: Named): string => showLabel(label, name);

/** What a field is called, by its key. */
export const getFieldLabel = (key: string, field: { label?: Label } | undefined): string =>
	showLabel(field?.label, key);

/** What an option of a `select()` is called. */
export const getOptionLabel = (
	field: { labels?: Partial<Record<string, Label>> },
	option: string
): string => showLabel(field.labels?.[option], option);

interface NamedItems extends Named {
	itemLabel?: Label;
}

/** What one item of a collection is called, such as `Post`. */
export const getItemLabel = ({ itemLabel }: Pick<NamedItems, 'itemLabel'>): string =>
	itemLabel === undefined ? m.item() : showLabel(itemLabel, m.item());

/** The same inside a sentence. */
export const getItemNoun = (collection: Pick<NamedItems, 'itemLabel'>): string =>
	getItemLabel(collection).toLowerCase();

/** What several items of a collection are called inside a sentence, such as `posts`. */
export const getItemsNoun = (collection: Named): string => getLabel(collection).toLowerCase();
