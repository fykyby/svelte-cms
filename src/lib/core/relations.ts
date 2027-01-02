import * as v from 'valibot';
import { m } from '../paraglide/messages.js';
import { getItemNoun, getFieldLabel, getLabel, type Label } from './labels.js';
import type { CmsConfig } from './config.js';
import type { CollectionDefinition } from './definitions.js';
import {
	createIdSchema,
	isId,
	type Field,
	type Fields,
	type RelationField,
	type RelationsField
} from './fields.js';
import { isRecord } from './guards.js';
import { showItem, type ItemValues, type LoadedItems, type RelatedItem } from './items.js';

interface RelationOptions {
	label?: Label;
	required?: boolean;
	/** Allows any number of items, in an order that editors choose, such as the tags of a post. */
	many?: boolean;
	/**
	 * Makes sure that an item is only chosen once, such as a profile that belongs to one author.
	 * Checked when the item with the relation is published.
	 */
	unique?: boolean;
}

/** A field that points to one or more items. */
export type AnyRelation = RelationField | RelationsField;

export const isRelation = (field: Field | undefined): field is AnyRelation =>
	field?.kind === 'relation' || field?.kind === 'relations';

/**
 * An item of a collection, such as the category of a post. Only collections can have it.
 * Components get the live item with its own fields. It is undefined if none is chosen, and also when
 * the item isn't live or was deleted, even if it is required.
 *
 * With `many: true` they get an array of those that are live. `many` and `unique` together say how
 * many items there can be on each side:
 *
 * - `relation(categories)`: a post has one category, and a category many posts.
 * - `relation(tags, { many: true })`: a post has many tags, and a tag many posts.
 * - `relation(profiles, { unique: true })`: an author has one profile, and a profile one author.
 * - `relation(chapters, { many: true, unique: true })`: a book has many chapters, and a chapter one
 *   book.
 *
 * `relation('self')` points to the collection that has it, such as the parent of a category. Those
 * items come without their own relations to the collection, as these could go on forever.
 */
export function relation(
	collection: 'self',
	options: RelationOptions & { many: true }
): RelationsField & { self: true };
export function relation(
	collection: 'self',
	options?: RelationOptions & { many?: false }
): RelationField & { self: true };
export function relation<F extends Fields>(
	collection: CollectionDefinition<F>,
	options: RelationOptions & { many: true }
): RelationsField<ItemValues<F>>;
export function relation<F extends Fields>(
	collection: CollectionDefinition<F>,
	options?: RelationOptions & { many?: false }
): RelationField<ItemValues<F>>;
export function relation(
	collection: CollectionDefinition | 'self',
	options: RelationOptions = {}
): AnyRelation {
	return collection === 'self'
		? createRelation(UNKNOWN, options, true)
		: createRelation(collection, options, false);
}

/** Stands for the collection of `relation('self')`, which isn't defined yet at that point. */
const UNKNOWN: CollectionDefinition = {
	name: 'self',
	label: 'Items',
	private: false,
	readOnly: false,
	slug: 'title',
	version: 1,
	fields: {},
	type: 'collection'
};

/** Makes the `relation('self')` fields of a collection point to it. */
export function connectSelf<F extends Fields>(fields: F, collection: CollectionDefinition): F {
	// The fields are copied, as an app can use the same ones in several collections.
	const connected = Object.entries(fields).map(([key, field]): [string, Field] => {
		if (field.kind === 'array' && findRelations(field.fields).some(({ field }) => field.self)) {
			throw new Error(
				`Collection "${collection.name}": the \`array\` "${key}" can't have a relation to the same collection. Use \`many: true\` instead`
			);
		}
		if (!isRelation(field) || !field.self) return [key, field];
		const { label, required, unique, kind } = field;
		const options = { label, required, unique, many: kind === 'relations' };
		return [key, createRelation(collection, options, true)];
	});
	return Object.fromEntries(connected) as F;
}

/** What an item shows of itself where another one of its collection points to it. */
const omitSelf = (fields: Fields): Fields =>
	Object.fromEntries(
		Object.entries(fields).filter(([, field]) => !isRelation(field) || !field.self)
	);

function createRelation(
	collection: CollectionDefinition,
	{ label, required = false, many = false, unique = false }: RelationOptions,
	self: boolean
): AnyRelation {
	const settings = { label, collection, required, unique, self };
	const choose = () => m.choose_an_item_noun({ noun: getItemNoun(collection) });
	const showAll = (field: AnyRelation, ...[value, files, loaded]: Parameters<Field['show']>) =>
		getRelated(field, value, loaded).map((item) =>
			showItem(self ? omitSelf(collection.fields) : collection.fields, item, files, loaded)
		);

	// Unlike other text, drafts don't keep a value that isn't an id: there is nothing to correct in it.
	if (many) {
		const schema = v.pipe(
			v.array(createIdSchema(true, choose)),
			v.check(
				(ids) => !required || ids.length > 0,
				() => m.choose_at_least_one({ noun: getItemNoun(collection) })
			)
		);
		const field: RelationsField = {
			...settings,
			kind: 'relations',
			schema: required ? schema : v.optional(schema, () => []),
			read: (value) => (Array.isArray(value) ? [...new Set(value.filter(isId))] : []),
			show: (...args) => showAll(field, ...args)
		};
		return field;
	}

	const field: RelationField = {
		...settings,
		kind: 'relation',
		schema: createIdSchema(required, choose),
		read: (value) => (isId(value) ? value : ''),
		show: (...args) => showAll(field, ...args)[0]
	};
	return field;
}

/** The ids of the items that a relation points to. */
export const readIds = (field: AnyRelation, value: unknown): string[] =>
	[field.read(value)].flat().filter(Boolean);

/** The live items that a relation points to. */
export function getRelated(
	field: AnyRelation,
	value: unknown,
	loaded: LoadedItems | undefined
): RelatedItem[] {
	return readIds(field, value).flatMap((id) => {
		const item = loaded?.related?.get(id);
		return item?.collection === field.collection.name ? [item] : [];
	});
}

/** What a relation saves once it points to an item, or no longer does. */
export function changeRelation(
	field: AnyRelation,
	value: unknown,
	id: string,
	chosen: boolean
): string | string[] {
	if (field.kind === 'relation') {
		const own = field.read(value);
		return chosen ? id : own === id ? '' : own;
	}
	const others = field.read(value).filter((other) => other !== id);
	// Those that were already chosen keep their place.
	return chosen ? field.read([...field.read(value), id]) : others;
}

/**
 * Empties the relations that can't point to the same item twice, lists included. For a copy of an
 * item, which could otherwise never be published next to the first one.
 */
export function omitUnique(fields: Fields, data: Record<string, unknown>): Record<string, unknown> {
	return Object.fromEntries(
		Object.entries(data).map(([key, value]) => {
			const field = Object.hasOwn(fields, key) ? fields[key] : undefined;
			if (isRelation(field)) return [key, field.unique ? field.read(undefined) : value];
			if (field?.kind !== 'array' || !Array.isArray(value)) return [key, value];
			return [
				key,
				value.map((item: unknown) => (isRecord(item) ? omitUnique(field.fields, item) : item))
			];
		})
	);
}

/** What a relation in saved data points to. */
export interface Reference {
	collection: CollectionDefinition;
	id: string;
	/** Which relation it is, like `category`, or `tags.tag` if it is in a list. */
	path: string;
	/** Whether both are in the same collection. */
	self: boolean;
}

/** The items that a set of values points to, lists included. */
export function findReferences(fields: Fields, data: unknown, prefix = ''): Reference[] {
	if (!isRecord(data)) return [];

	return Object.entries(fields).flatMap(([key, field]): Reference[] => {
		const value = Object.hasOwn(data, key) ? data[key] : undefined;
		const path = prefix + key;
		if (isRelation(field)) {
			const { collection, self } = field;
			return readIds(field, value).map((id) => ({ collection, id, path, self }));
		}
		if (field.kind !== 'array' || !Array.isArray(value)) return [];
		return value.flatMap((item) => findReferences(field.fields, item, `${path}.`));
	});
}

/** A relation in a set of fields. */
export interface FoundRelation {
	/** Like `category`, or `tags.tag` if it is in a list. */
	path: string;
	field: AnyRelation;
}

/** The relations in a set of fields, lists included. */
export function findRelations(fields: Fields): FoundRelation[] {
	return Object.entries(fields).flatMap(([key, field]): FoundRelation[] => {
		if (isRelation(field)) return [{ path: key, field }];
		if (field.kind !== 'array') return [];
		return findRelations(field.fields).map(({ path, field }) => ({
			path: `${key}.${path}`,
			field
		}));
	});
}

/** A relation of one collection that points to another, seen from the other side. */
export interface RelationSource extends FoundRelation {
	/** The collection that has the relation. */
	collection: CollectionDefinition;
	label: string;
}

/** The relations that point to a collection. */
export function findRelationSources(
	{ collections = [] }: Pick<CmsConfig, 'collections'>,
	name: string
): RelationSource[] {
	return collections.flatMap((collection) => {
		const relations = findRelations(collection.fields).filter(
			({ field }) => field.collection.name === name
		);
		return relations.map(({ path, field }) => {
			// Posts can point to people as their author and as their editor. Among posts, the name of the
			// collection alone wouldn't say anything.
			const label =
				relations.length > 1 || field.self
					? `${getLabel(collection)}: ${getRelationLabel(path, field)}`
					: getLabel(collection);
			return { collection, path, field, label };
		});
	});
}

export const getRelationLabel = (path: string, field: AnyRelation): string =>
	getFieldLabel(path.split('.').at(-1) ?? '', field);

/** What the data of an item contains if its relation points to `id`. */
export function toRelationPattern(
	path: string,
	field: AnyRelation,
	id: string
): Record<string, unknown> {
	const [key = '', ...rest] = path.split('.');
	if (rest.length) return { [key]: [toRelationPattern(rest.join('.'), field, id)] };
	return { [key]: field.kind === 'relations' ? [id] : id };
}
