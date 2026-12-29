import { findCollection, type CmsConfig } from './config.js';
import { toDay } from './days.js';
import type { CollectionDefinition } from './definitions.js';
import {
	findFieldIssues,
	findMediaIds,
	type ArrayField,
	type Field,
	type Fields
} from './fields.js';
import { isIncomplete, readFilters, resolveFilters, type ListFilter } from './filters.js';
import { applyFormat, getFormats, type Format } from './formats.js';
import { isRecord } from './guards.js';
import type { ItemLists, ItemsQuery, LiveItem } from './items.js';
import { findSortFields, getSourceFields } from './sources.js';
import {
	applyListParams,
	getVisitorControls,
	readVisitorOptions,
	type ListParams,
	type VisitorOptions
} from './visitors.js';

/** Shows a field of an item. */
export interface FieldConnection {
	/** The key of the item's field. */
	from: string;
	/** The name of the format that turns it into text. */
	format?: string;
}

/** The same value for every item of a list, typed by an editor. */
export interface FixedValue {
	value: unknown;
}

/** Fills a list with the items of a collection. */
export interface ListConnection {
	/** The name of the collection. */
	collection: string;
	/** What each item fills in, by the key of the list's field. */
	fields: Record<string, FieldConnection | FixedValue>;
	/** Items have to pass all of them. */
	filters?: ListFilter[];
	/** Leaves out the item that the page shows. */
	excludeCurrent?: true;
	/** What visitors can choose. Only for lists that can have more pages. */
	visitors?: VisitorOptions;
	/** The key of the item's field to sort by. Without it, they are sorted by when they went live. */
	orderBy?: string;
	order: 'asc' | 'desc';
	/** How many there are. If the list has more pages, on each of them. */
	limit: number;
	/** Shows only the first items, in a list that could have more pages. */
	singlePage?: true;
}

/** What fills in the fields of a block instead of an editor, by the key of the block's field. */
export type Connections = Record<string, FieldConnection | ListConnection>;

const DEFAULT_LIMIT = 6;
const MAX_LIMIT = 100;

/** Kinds that show the same value. Lists have fields, and choices options, of their own. */
const KINDS: readonly Field['kind'][] = [
	'text',
	'textarea',
	'link',
	'bool',
	'number',
	'date',
	'time',
	'image',
	'file',
	'richText'
];
export const isListConnection = (
	connection: FieldConnection | ListConnection
): connection is ListConnection => 'collection' in connection;

export const isFixedValue = (connection: FieldConnection | FixedValue): connection is FixedValue =>
	'value' in connection;

const isPlainText = ({ kind }: Field) => kind === 'text' || kind === 'textarea';

/** Whether a field can show another one as it is: both must have the same kind of value. */
export function showsDirectly(target: Field, source: Field): boolean {
	if (isPlainText(target) && isPlainText(source)) return true;
	return target.kind === source.kind && KINDS.includes(target.kind);
}

/** The formats in which a field can show another one. Only text fields can show formatted values. */
export function findFormats(config: CmsConfig, target: Field, source: Field): Format[] {
	return isPlainText(target) ? getFormats(config).filter(({ kind }) => kind === source.kind) : [];
}

/** Connects two fields in the simplest way there is. Undefined if they don't go together. */
export function connectField(
	config: CmsConfig,
	target: Field,
	collection: CollectionDefinition,
	from: string
): FieldConnection | undefined {
	const sources = getSourceFields(collection);
	const source = Object.hasOwn(sources, from) ? sources[from] : undefined;
	if (!source) return;
	if (showsDirectly(target, source)) return { from };

	const [format] = findFormats(config, target, source);
	return format && { from, format: format.name };
}

/** The keys of the item's fields that a field can show. */
export function findSources(
	config: CmsConfig,
	target: Field,
	collection: CollectionDefinition
): string[] {
	return Object.keys(getSourceFields(collection)).filter((key) =>
		connectField(config, target, collection, key)
	);
}

/**
 * Leaves out saved connections that no longer work, as the fields, collections and formats may have
 * changed since. Those fields go back to what is typed in them. `collection` is the one whose items
 * the page shows; lists can be filled on every page.
 */
export function readConnections(
	config: CmsConfig,
	fields: Fields,
	collection: CollectionDefinition | undefined,
	value: unknown
): Connections {
	return readEntries(fields, value, (field, saved) =>
		field.kind === 'array'
			? readListConnection(config, field, collection, saved)
			: collection && readFieldConnection(config, field, collection, saved)
	);
}

function readFieldConnection(
	config: CmsConfig,
	target: Field,
	collection: CollectionDefinition,
	saved: unknown
): FieldConnection | undefined {
	// Only the key is short for a connection without a format.
	const { from, format } = isRecord(saved) ? saved : { from: saved, format: undefined };
	if (typeof from !== 'string') return;

	const simplest = connectField(config, target, collection, from);
	if (!simplest || format === undefined) return simplest?.format ? undefined : simplest;

	const source = getSourceFields(collection)[from];
	const found = source && findFormats(config, target, source).find(({ name }) => name === format);
	return found && { from, format: found.name };
}

function readListConnection(
	config: CmsConfig,
	list: ArrayField,
	current: CollectionDefinition | undefined,
	saved: unknown
): ListConnection | undefined {
	if (!isRecord(saved) || typeof saved.collection !== 'string') return;
	const collection = findCollection(config, saved.collection);
	if (!collection) return;

	const hasCurrent = current?.name === collection.name;
	const filters = readFilters(collection, hasCurrent, saved.filters);
	const orderBy = findSortFields(collection).find((key) => key === saved.orderBy);
	const visitors = list.paginate ? readVisitorOptions(collection, saved.visitors) : undefined;
	return {
		collection: collection.name,
		fields: readEntries(list.fields, saved.fields, (field, connection) =>
			isRecord(connection) && 'value' in connection
				? { value: field.read(connection.value) }
				: readFieldConnection(config, field, collection, connection)
		),
		...(filters.length ? { filters } : {}),
		...(hasCurrent && saved.excludeCurrent === true ? { excludeCurrent: true } : {}),
		...(visitors ? { visitors } : {}),
		...(orderBy === undefined ? {} : { orderBy }),
		order: saved.order === 'asc' ? 'asc' : 'desc',
		limit: readLimit(list, saved.limit),
		...(list.paginate && saved.singlePage === true ? { singlePage: true } : {})
	};
}

function readLimit({ max = MAX_LIMIT }: ArrayField, value: unknown): number {
	const limit = typeof value === 'number' && Number.isFinite(value) ? value : DEFAULT_LIMIT;
	return Math.max(1, Math.min(Math.trunc(limit), max, MAX_LIMIT));
}

function readEntries<T>(
	fields: Fields,
	value: unknown,
	read: (field: Field, saved: unknown) => T | undefined
): Record<string, T> {
	if (!isRecord(value)) return {};

	return Object.fromEntries(
		Object.entries(value).flatMap(([key, saved]): [string, T][] => {
			const field = Object.hasOwn(fields, key) ? fields[key] : undefined;
			const connection = field && read(field, saved);
			return connection === undefined ? [] : [[key, connection]];
		})
	);
}

/** Connects the fields that have the same name, for a new block. */
export function matchConnections(
	config: CmsConfig,
	fields: Fields,
	collection: CollectionDefinition
): Record<string, FieldConnection> {
	return Object.fromEntries(
		Object.entries(fields).flatMap(([key, field]): [string, FieldConnection][] => {
			const connection = connectField(config, field, collection, key);
			return connection ? [[key, connection]] : [];
		})
	);
}

/** Fills a list with a collection. Its first link leads to the item, unless a name says otherwise. */
export function connectList(
	config: CmsConfig,
	list: ArrayField,
	collection: CollectionDefinition
): ListConnection {
	const fields: ListConnection['fields'] = matchConnections(config, list.fields, collection);
	const target = Object.keys(list.fields).find((key) => list.fields[key]?.kind === 'link');
	if (target !== undefined) fields[target] ??= { from: 'url' };

	return {
		collection: collection.name,
		fields,
		order: 'desc',
		limit: readLimit(list, undefined)
	};
}

/** The name under which the items of a connected list are loaded. */
export const listKey = (blockId: string, field: string) => `${blockId}.${field}`;

/**
 * What to load for the connected lists of a block, by the key of their field. `current` is the item
 * that the page shows, and `params` what the visitor chose.
 */
export function findConnectedLists(
	config: CmsConfig,
	fields: Fields,
	connections: unknown,
	current?: ConnectionSources['item'],
	params: ListParams = {}
): Map<string, ItemsQuery> {
	const found = new Map<string, ItemsQuery>();

	for (const [key, saved] of Object.entries(
		readConnections(config, fields, current?.collection, connections)
	)) {
		const field = fields[key];
		if (field?.kind !== 'array' || !isListConnection(saved)) continue;
		const collection = findCollection(config, saved.collection);
		if (!collection) continue;

		const used = Object.values(saved.fields).flatMap((connection) =>
			isFixedValue(connection) ? [] : [connection.from]
		);
		const query: ItemsQuery = {
			collection,
			fields: Object.fromEntries(
				Object.entries(collection.fields).filter(([key]) => used.includes(key))
			),
			perPage: saved.limit,
			paginated: field.paginate && !saved.singlePage,
			orderBy: saved.orderBy,
			order: saved.order,
			filters: resolveFilters(config, collection, saved.filters ?? [], current?.data),
			exclude: saved.excludeCurrent && current?.id
		};
		found.set(key, saved.visitors ? applyListParams(query, saved.visitors, params) : query);
	}
	return found;
}

/** The ids of the files that editors chose for all items of a list. */
export function findConnectionMedia(
	config: CmsConfig,
	fields: Fields,
	connections: unknown
): string[] {
	return Object.entries(readConnections(config, fields, undefined, connections)).flatMap(
		([key, connection]) => {
			const field = fields[key];
			if (field?.kind !== 'array' || !isListConnection(connection)) return [];
			return findMediaIds(field.fields, getFixedValues(connection));
		}
	);
}

const getFixedValues = ({ fields }: ListConnection): Record<string, unknown> =>
	Object.fromEntries(
		Object.entries(fields).flatMap(([key, connection]) =>
			isFixedValue(connection) ? [[key, connection.value]] : []
		)
	);

interface ConnectionSources {
	/** The item that the page shows. */
	item?: LiveItem & { collection: CollectionDefinition };
	lists?: ItemLists;
	/** What the visitor chose. */
	params?: ListParams;
}

/** Puts the values of items in the fields of a block that are connected to them. */
export function fillConnections(
	config: CmsConfig,
	block: { id: string; data: Record<string, unknown>; connections?: unknown },
	fields: Fields,
	{ item, lists, params = {} }: ConnectionSources
): Record<string, unknown> {
	const filled = { ...block.data };
	const connections = readConnections(config, fields, item?.collection, block.connections);

	for (const [key, connection] of Object.entries(connections)) {
		const field = fields[key];
		if (!field) continue;

		if (!isListConnection(connection)) {
			if (item) filled[key] = readSource(config, item.collection, item, connection);
			continue;
		}

		const collection = findCollection(config, connection.collection);
		const list = lists?.get(listKey(block.id, key));
		const items = collection
			? (list?.items ?? []).map((item) =>
					Object.fromEntries(
						Object.entries(connection.fields).map(([key, connection]) => [
							key,
							isFixedValue(connection)
								? connection.value
								: readSource(config, collection, item, connection)
						])
					)
				)
			: [];
		if (field.kind !== 'array' || !field.paginate || !list) {
			filled[key] = items;
			continue;
		}
		const controls =
			collection && connection.visitors
				? getVisitorControls(collection, connection.visitors, connection, params)
				: undefined;
		filled[key] = { ...list, items, ...(controls ? { controls } : {}) };
	}
	return filled;
}

/** The value of an item's field, as the connected field would save it. */
function readSource(
	config: CmsConfig,
	collection: CollectionDefinition,
	{ data, url, publishedAt }: LiveItem,
	{ from, format: name }: FieldConnection
): unknown {
	const values: Record<string, unknown> = {
		...data,
		url,
		publishedAt: toDay(publishedAt, config.timeZone)
	};
	const source = getSourceFields(collection)[from];
	const format = getFormats(config).find((format) => format.name === name);
	return format && source ? applyFormat(format, source, values[from]) : values[from];
}

/** The path of a filter in the issues of a block. No field can have it, as names have no colon. */
export const filterPath = (list: string, index: number) => `${list}:filters.${index}`;

/** What is wrong with connected lists, by the path of the field, like `cards.title`. */
export function findConnectionIssues(
	fields: Fields,
	connections: Connections
): Record<string, string[]> {
	const found: Record<string, string[]> = {};

	for (const [key, connection] of Object.entries(connections)) {
		const list = fields[key];
		if (list?.kind !== 'array' || !isListConnection(connection)) continue;

		for (const [name, field] of Object.entries(list.fields)) {
			const filled = connection.fields[name];
			if (filled && isFixedValue(filled)) {
				const issues = findFieldIssues({ [name]: field }, { [name]: filled.value });
				for (const [path, messages] of Object.entries(issues)) found[`${key}.${path}`] = messages;
			} else if (!filled && 'required' in field && field.required) {
				found[`${key}.${name}`] = ['Choose what to show here'];
			}
		}
		for (const [index, filter] of (connection.filters ?? []).entries()) {
			if (isIncomplete(filter)) found[filterPath(key, index)] = ['Enter a value'];
		}
	}
	return found;
}

/** Leaves out what is connected: the fields that are left, or their values. */
export function omitConnected<T>(
	record: Record<string, T>,
	connections: Connections
): Record<string, T> {
	return Object.fromEntries(
		Object.entries(record).filter(([key]) => !Object.hasOwn(connections, key))
	);
}
