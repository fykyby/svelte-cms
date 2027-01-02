import * as v from 'valibot';
import { m } from '../paraglide/messages.js';
import { getFieldLabel, getOptionLabel } from './labels.js';
import type { CollectionDefinition } from './definitions.js';
import { findTargetLinks, isId, type Field } from './fields.js';
import type { ItemFilter } from './filters.js';
import { applyFormat, getFormats } from './formats.js';
import { findTitleField, type ItemDate } from './items.js';
import { readLinkTarget, showLink, type LinkPaths } from './links.js';
import type { PageStatus } from './page-settings.js';
import { listSchema, readListQuery, writeListQuery, type ListQuery } from './pagination.js';
import {
	findRelations,
	getRelationLabel,
	isRelation,
	readIds,
	type AnyRelation
} from './relations.js';
import { SLUG_LABELS } from './slugs.js';
import { getSourceLabel } from './sources.js';

/** Columns besides the title and the status. A slug isn't a field, but can be shown like one. */
const SLUG = 'slug';
/** So can the dates. These are their names in an address, for the order of the list. */
const DATE_SORTS: Record<ItemDate, string> = { createdAt: 'created', updatedAt: 'updated' };

export const isItemDate = (key: string): key is ItemDate => Object.hasOwn(DATE_SORTS, key);

const COLUMN_KINDS: readonly Field['kind'][] = [
	'text',
	'link',
	'bool',
	'number',
	'date',
	'time',
	'select',
	'relation',
	'relations'
];

/** The keys that the admin's list of a collection can have columns for. */
export function findColumns({ fields, private: isPrivate }: CollectionDefinition): string[] {
	const titleField = findTitleField(fields);
	const keys = Object.entries(fields)
		.filter(([key, { kind }]) => key !== titleField && COLUMN_KINDS.includes(kind))
		.map(([key]) => key);
	// The list of a private collection always shows when its items were created, instead of a status.
	return isPrivate ? [...keys, 'updatedAt'] : [SLUG, ...keys, 'createdAt', 'updatedAt'];
}

/** The columns until someone chooses others: those of the definition, or the slug, relations and dates. */
export function getDefaultColumns(collection: CollectionDefinition): string[] {
	const { fields, columns } = collection;
	return findColumns(collection).filter((key) =>
		columns ? columns.includes(key) : key === SLUG || isItemDate(key) || isRelation(fields[key])
	);
}

export const getColumnLabel = (collection: CollectionDefinition, key: string): string =>
	key === SLUG ? SLUG_LABELS[collection.slug]() : getSourceLabel(collection, key);

/**
 * What an address calls a column to sort by. Fields have a prefix, as they can be named like the title
 * or the status. Undefined for links, which are saved as an id.
 */
export function getColumnSort({ fields }: CollectionDefinition, key: string): string | undefined {
	if (isItemDate(key)) return DATE_SORTS[key];
	const field = Object.hasOwn(fields, key) ? fields[key] : undefined;
	if (!field) return key === SLUG ? SLUG : undefined;
	return field.kind === 'link' ? undefined : `field.${key}`;
}

/** An item that another one points to, in a list. */
export interface RelatedTitle {
	id: string;
	title: string;
}

/** The value of `filter.category` for items whose relation is empty. */
export const NONE = 'none';
const PREFIX = 'filter.';
const MAX_FILTERS = 20;

export const statusSchema = v.picklist(['draft', 'changed', 'published']);

export const STATUS_LABELS: Record<PageStatus, () => string> = {
	draft: m.draft,
	changed: m.unpublished_changes,
	published: m.published
};

/** The orders of a list in the admin. New items have no other date yet than when they were added. */
export const ITEM_ORDERS = {
	newest: m.newest_first,
	oldest: m.oldest_first,
	title: m.title_a_to_z,
	'title-desc': m.title_z_to_a
};

export type ItemOrder = keyof typeof ITEM_ORDERS;

/** Which items the admin shows, from an address like `?search=about&status=draft&filter.category=…`. */
export const itemListSchema = v.object({
	...listSchema.entries,
	status: v.optional(statusSchema),
	/** Values by the path of a field. Those that don't fit it have no effect. */
	filters: v.optional(
		v.pipe(
			v.record(v.pipe(v.string(), v.maxLength(200)), v.pipe(v.string(), v.maxLength(200))),
			v.check((filters) => Object.keys(filters).length <= MAX_FILTERS)
		),
		{}
	)
});

export type ItemListQuery = v.InferOutput<typeof itemListSchema>;

export function readItemListQuery(url: {
	searchParams: Pick<URLSearchParams, 'get'> & Iterable<[string, string]>;
}): ItemListQuery {
	const { searchParams } = url;
	const status = searchParams.get('status');
	const filters = [...searchParams]
		.filter(([name, value]) => name.startsWith(PREFIX) && value && value.length <= 200)
		.map(([name, value]) => [name.slice(PREFIX.length), value] as const)
		.filter(([path]) => path && path.length <= 200)
		.slice(0, MAX_FILTERS);
	return {
		...readListQuery(url),
		...(v.is(statusSchema, status) ? { status } : {}),
		filters: Object.fromEntries(filters)
	};
}

/** The opposite: what goes after the path in an address. */
export function writeItemListQuery({
	status,
	filters = {},
	...list
}: ListQuery & Partial<ItemListQuery>): string {
	const params = [
		writeListQuery(list).slice(1),
		status ? `status=${status}` : '',
		...Object.entries(filters).map(
			([path, value]) => `${PREFIX}${encodeURIComponent(path)}=${encodeURIComponent(value)}`
		)
	].filter(Boolean);
	return params.length ? `?${params.join('&')}` : '';
}

/** Something that the admin's list of a collection can be filtered by. */
export interface ListFilterField {
	/** The key of the field, or `tags.tag` for a relation in a list. */
	path: string;
	label: string;
	field: Extract<Field, { kind: 'select' | 'bool' }> | AnyRelation;
}

export function findListFilters(collection: CollectionDefinition): ListFilterField[] {
	const relations = findRelations(collection.fields);

	return Object.entries(collection.fields).flatMap(([key, field]): ListFilterField[] => {
		const label = getFieldLabel(key, field);
		if (field.kind === 'select' || field.kind === 'bool') return [{ path: key, label, field }];
		if (isRelation(field)) return [{ path: key, label, field }];
		return relations
			.filter(({ path }) => path.startsWith(`${key}.`))
			.map(({ path, field }) => ({
				path,
				label: `${label}: ${getRelationLabel(path, field)}`,
				field
			}));
	});
}

/** `empty` is for the items that have nothing in a field. */
type ResolvedFilter = ItemFilter | { empty: string };

/** The filters of a list that work, ready to use. */
export function resolveListFilters(
	collection: CollectionDefinition,
	filters: Record<string, string>
): ResolvedFilter[] {
	return findListFilters(collection).flatMap((found): ResolvedFilter[] => {
		const { path, field } = found;
		const value = Object.hasOwn(filters, path) ? filters[path] : undefined;
		if (value === undefined) return [];

		if (field.kind === 'bool') {
			if (value !== 'true' && value !== 'false') return [];
			return [{ key: path, field, is: value === 'true' ? 'on' : 'off' }];
		}
		if (field.kind === 'select') {
			return field.options.includes(value) ? [{ key: path, field, is: 'is', value }] : [];
		}
		if (value === NONE) return path.includes('.') ? [] : [{ empty: path }];
		return isId(value) ? [{ key: path, field, is: 'is', value }] : [];
	});
}

/** The ids that the columns of a row need the titles of. */
export function findColumnIds(
	{ fields }: CollectionDefinition,
	columns: string[],
	data: Record<string, unknown>
): string[] {
	return columns.flatMap((key) => {
		const field = fields[key];
		return isRelation(field) ? readIds(field, data[key]) : [];
	});
}

/** The links to pages and items that the columns of a row need the paths of. */
export function findColumnLinks(
	{ fields }: CollectionDefinition,
	columns: string[],
	data: Record<string, unknown>
): string[] {
	const shown = Object.entries(fields).filter(
		([key, { kind }]) => kind === 'link' && columns.includes(key)
	);
	return findTargetLinks(Object.fromEntries(shown), data);
}

/** What a row has in its columns. Relations become the items they point to, and links their path. */
export function readColumns(
	{ fields }: CollectionDefinition,
	columns: string[],
	data: Record<string, unknown>,
	titles: ReadonlyMap<string, string>,
	paths: LinkPaths = new Map()
): Record<string, unknown> {
	return Object.fromEntries(
		columns.flatMap((key) => {
			const field = fields[key];
			if (!field) return [];
			if (field.kind === 'link') {
				const link = field.read(data[key]);
				return [[key, readLinkTarget(link) ? showLink(link, paths) : link]];
			}
			if (!isRelation(field)) return [[key, field.read(data[key])]];

			const related = readIds(field, data[key]).flatMap((id): RelatedTitle[] => {
				const title = titles.get(id);
				return title === undefined ? [] : [{ id, title }];
			});
			return [[key, related]];
		})
	);
}

/** The formats for the values that aren't text yet. */
const FORMATS: Partial<Record<Field['kind'], string>> = {
	time: 'time',
	number: 'number'
};

/**
 * A value of `readColumns` as text. Empty if there is none, also while the values of a column that
 * was just turned on are still loading. Times and numbers follow the language
 * of the browser, like everything in the admin panel, not that of the site.
 */
export function describeColumn(
	field: Field | undefined,
	value: unknown,
	locale = new Intl.DateTimeFormat().resolvedOptions().locale
): string {
	if (!field || value === undefined) return '';
	if (isRelation(field)) return (value as RelatedTitle[]).map(({ title }) => title).join(', ');
	if (field.kind === 'bool') return value ? m.yes() : m.no();

	if (field.kind === 'select') return typeof value === 'string' ? getOptionLabel(field, value) : '';

	const format = getFormats({ locale }).find(({ name }) => name === FORMATS[field.kind]);
	if (format) return applyFormat(format, field, value);
	return typeof value === 'string' ? value : '';
}
