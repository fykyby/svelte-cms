import * as v from 'valibot';
import { m } from '../paraglide/messages.js';
import { type Label } from './labels.js';
import type { CollectionDefinition } from './definitions.js';
import type { ItemList, ItemsQuery, LoadedItems } from './items.js';
import { isRecord } from './guards.js';
import { isLink, readLinkTarget, showLink } from './links.js';
import type { CmsFile, CmsImage } from './media.js';
import {
	findImageIds,
	findLinks,
	firstLine,
	hasContent,
	isRichText,
	readRichText,
	showRichText,
	type RichTextContent,
	type StoredRichText
} from './rich-text.js';

interface FieldOptions {
	/** Shown above the field in the admin panel. Defaults to one made from the field's key. */
	label?: Label;
}

/** Files of the media library by their id, for the fields that show them. */
export type MediaFiles = ReadonlyMap<string, CmsFile>;

/** `Value` is what is saved and edited, `Shown` is what components get. */
interface BaseField<Value, Shown = Value> {
	label?: Label;
	/** Strict check of content that goes live. */
	schema: v.GenericSchema<unknown, Value>;
	/**
	 * Lenient read, used for drafts. Anything of the wrong type becomes the default value, but text
	 * that isn't allowed stays, so that it can be corrected.
	 */
	read: (value: unknown) => Value;
	/** Lenient read, used when content is shown. Never gives anything that isn't allowed. */
	show: (value: unknown, files: MediaFiles, loaded?: LoadedItems) => Shown;
}

export interface TextField extends BaseField<string> {
	kind: 'text' | 'textarea' | 'link';
	required: boolean;
}

export interface BoolField extends BaseField<boolean> {
	kind: 'bool';
}

/** Saves null if it is empty, as JSON has no undefined. */
export interface NumberField extends BaseField<number | null, number | undefined> {
	kind: 'number';
	required: boolean;
}

/** Saves a date as `2026-05-31` and a time as `09:30`. Empty if none is chosen. */
export interface DateField extends BaseField<string> {
	kind: 'date' | 'time';
	required: boolean;
}

export interface SelectField<Option extends string = string> extends BaseField<Option> {
	kind: 'select';
	options: readonly Option[];
	/** What editors see instead of the options, which are saved. */
	labels?: Partial<Record<Option, Label>>;
}

/** Saves the id of a file, which is in the media library unless a visitor uploaded it. */
interface MediaField<Kind extends string, Shown> extends BaseField<string, Shown | undefined> {
	kind: Kind;
	required: boolean;
}

export type ImageField = MediaField<'image', CmsImage>;
export type FileField = MediaField<'file', CmsFile>;

export interface RichTextField extends BaseField<StoredRichText, RichTextContent> {
	kind: 'richText';
	required: boolean;
	/** Whether it can have images. */
	images: boolean;
}

export interface ArrayField<Value = unknown, Shown = unknown> extends BaseField<Value[], Shown> {
	kind: 'array';
	fields: Fields;
	min: number;
	max?: number;
	/** Whether it has more pages when it is filled with a collection. */
	paginate: boolean;
}

/** The live items of a collection. Saves nothing, as there is nothing to edit. */
export interface ItemsField<Item = unknown> extends BaseField<null, ItemList<Item>>, ItemsQuery {
	kind: 'items';
}

interface RelationSettings {
	collection: CollectionDefinition;
	required: boolean;
	/** Whether no two items can point to the same one. */
	unique: boolean;
	/** Whether it points to items of its own collection. */
	self: boolean;
}

/** Points to an item of a collection. Saves its id. */
export interface RelationField<Item = unknown>
	extends BaseField<string, Item | undefined>, RelationSettings {
	kind: 'relation';
}

/** Points to any number of items of a collection. Saves their ids, in the editor's order. */
export interface RelationsField<Item = unknown>
	extends BaseField<string[], Item[]>, RelationSettings {
	kind: 'relations';
}

export type Field =
	| TextField
	| BoolField
	| NumberField
	| DateField
	| SelectField
	| ImageField
	| FileField
	| RichTextField
	| ArrayField
	| ItemsField
	| RelationField
	| RelationsField;
export type Fields = Record<string, Field>;

/** What components get for a set of fields. */
export type FieldValues<F extends Fields> = {
	[Key in keyof F]: ReturnType<F[Key]['show']>;
};

/** What is saved for a set of fields. */
export type StoredValues<F extends Fields> = {
	[Key in keyof F]: ReturnType<F[Key]['read']>;
};

interface TextOptions extends FieldOptions {
	required?: boolean;
}

function textField(
	kind: TextField['kind'],
	{ label, required = false }: TextOptions,
	isAllowed: (value: string) => boolean = () => true
): TextField {
	const schema = v.pipe(
		v.string(),
		v.check((value) => !required || value.trim() !== '', m.this_field_is_required),
		v.check((value) => value === '' || isAllowed(value), m.this_value_is_not_allowed)
	);

	const read = (value: unknown) => (typeof value === 'string' ? value : '');

	return {
		kind,
		label,
		required,
		schema: required ? schema : v.optional(schema, ''),
		read,
		show: (value) => (isAllowed(read(value)) ? read(value) : '')
	};
}

/** A single line of text. */
export function text(options: TextOptions = {}): TextField {
	return textField('text', options);
}

/** Several lines of text. */
export function textarea(options: TextOptions = {}): TextField {
	return textField('textarea', options);
}

/**
 * A page or an item of a collection, which editors choose, or an address that they type: a path, an
 * anchor, a web address, or a `mailto:` or `tel:` link. Components get where it leads now. It is
 * empty if the page or item isn't live or was deleted, even if the field is required.
 */
export function link(options: TextOptions = {}): TextField {
	const field = textField('link', options, isLink);
	return { ...field, show: (value, _, loaded) => showLink(field.read(value), loaded?.links) };
}

/** On or off. Off by default. */
export function bool({ label }: FieldOptions = {}): BoolField {
	const read = (value: unknown) => value === true;

	return { kind: 'bool', label, schema: v.optional(v.boolean(), false), read, show: read };
}

/**
 * A number, with or without decimals. Components get undefined if it is empty, which can also happen
 * when it is required: content may be older than the field.
 */
export function number({ label, required = false }: TextOptions = {}): NumberField {
	const read = (value: unknown) =>
		typeof value === 'number' && Number.isFinite(value) ? value : null;
	const schema = v.pipe(
		v.nullable(v.pipe(v.number(), v.finite())),
		v.check((value) => !required || value !== null, m.this_field_is_required)
	);

	return {
		kind: 'number',
		label,
		required,
		schema: required ? schema : v.optional(schema, null),
		read,
		show: (value) => read(value) ?? undefined
	};
}

/** Unlike other text, drafts don't keep a value that isn't valid: its input couldn't show it. */
function dateField(
	kind: DateField['kind'],
	options: TextOptions,
	isValid: (value: string) => boolean
): DateField {
	const { label, required, schema } = textField('text', options, isValid);
	const read = (value: unknown) => (typeof value === 'string' && isValid(value) ? value : '');

	return { kind, label, required, schema, read, show: read };
}

/** Rules out days that don't exist, like February 30. */
function isDate(value: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const parsed = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A day without a time or time zone, as `2026-05-31`. Components get an empty string if none is chosen. */
export function date(options: TextOptions = {}): DateField {
	return dateField('date', options, isDate);
}

/** A time of day in 24 hours, as `09:30`. Components get an empty string if none is chosen. */
export function time(options: TextOptions = {}): DateField {
	return dateField('time', options, (value) => TIME.test(value));
}

interface SelectOptions<Option extends string> extends FieldOptions {
	/** What editors see instead of an option. Defaults to a text made from it. Visitors never see it. */
	labels?: Partial<Record<Option, Label>>;
}

/** One of a fixed list of options. The first one is the default. */
export function select<const Option extends string>(
	options: readonly [Option, ...Option[]],
	{ label, labels }: SelectOptions<Option> = {}
): SelectField<Option> {
	const [fallback] = options;
	const read = (value: unknown) => options.find((option) => option === value) ?? fallback;

	return {
		kind: 'select',
		label,
		options,
		labels,
		schema: v.optional(v.picklist(options), () => fallback),
		read,
		show: read
	};
}

const ID = v.pipe(v.string(), v.uuid());

export const isId = (value: unknown): value is string => v.is(ID, value);

/** Strict check of a field that saves the id of something else. */
export function createIdSchema(
	required: boolean,
	message: () => string
): v.GenericSchema<unknown, string> {
	const schema = v.pipe(
		v.string(),
		v.check((value) => !required || value !== '', message),
		v.check((value) => value === '' || isId(value), message)
	);
	return required ? schema : v.optional(schema, '');
}

function mediaField<Kind extends string, Shown>(
	kind: Kind,
	{ label, required = false }: TextOptions,
	message: () => string,
	pick: (file: CmsFile | undefined) => Shown | undefined
): MediaField<Kind, Shown> {
	const read = (value: unknown) => (typeof value === 'string' ? value : '');

	return {
		kind,
		label,
		required,
		schema: createIdSchema(required, message),
		read,
		show: (value, files) => pick(files.get(read(value)))
	};
}

/**
 * An image from the media library. Components get its attributes, so `<img {...image} sizes="…">`
 * works. It is undefined if none is chosen, and also when it was deleted, even if it is required.
 */
export function image(options: TextOptions = {}): ImageField {
	return mediaField('image', options, m.choose_an_image, (file) => file?.image);
}

/**
 * Any file from the media library, images included, or one that a visitor uploaded. Components get its
 * `url`, `name`, `type` and `size`. Like an image, it can always be undefined.
 */
export function file(options: TextOptions = {}): FileField {
	return mediaField('file', options, m.choose_a_file, (file) => file);
}

interface RichTextOptions extends TextOptions {
	/** Lets editors put images from the media library between the text. Off by default. */
	images?: boolean;
}

/**
 * Text with headings, lists, quotes and links. Show it with the `RichText` component. Its `content` is
 * empty if there is no text.
 */
export function richText({
	label,
	required = false,
	images = false
}: RichTextOptions = {}): RichTextField {
	const read = (value: unknown) => readRichText(value, { images });
	const schema = v.pipe(
		v.unknown(),
		v.check((value) => isRichText(value, { images }), m.this_text_has_something_that_is_not),
		v.transform(read),
		v.check((document) => !required || hasContent(document), m.this_field_is_required)
	);

	return {
		kind: 'richText',
		label,
		required,
		images,
		schema: required ? schema : v.optional(schema, () => read(undefined)),
		read,
		show: (value, files, loaded) => showRichText(read(value), files, loaded?.links)
	};
}

interface ArrayOptions extends FieldOptions {
	/** The fewest items it can be published with. */
	min?: number;
	/** The most items it can be published with. */
	max?: number;
	/**
	 * Gives the component an `ItemList` instead of an array, so that it can link to the other pages
	 * when editors fill the list with a collection. What they type in is all on one page.
	 */
	paginate?: boolean;
}

/**
 * A list of items that all have the same fields. `min` and `max` are checked when it is published,
 * so components can still get fewer or more from content that is older than the limits.
 *
 * In a block on a page, editors can also fill it with the items of a collection.
 */
export function array<F extends Fields>(
	fields: F,
	options: ArrayOptions & { paginate: true }
): ArrayField<StoredValues<F>, ItemList<FieldValues<F>>>;
export function array<F extends Fields>(
	fields: F,
	options?: ArrayOptions & { paginate?: false }
): ArrayField<StoredValues<F>, FieldValues<F>[]>;
export function array<F extends Fields>(
	fields: F,
	{ label, min = 0, max, paginate = false }: ArrayOptions = {}
): ArrayField<StoredValues<F>> {
	const schema = v.pipe(
		v.array(fieldsSchema(fields)),
		v.minLength(min, () => m.add_at_least_items({ count: min })),
		v.maxLength(max ?? Infinity, () => m.use_at_most_items({ count: max ?? Infinity }))
	);

	const showItems = (value: unknown, files: MediaFiles, loaded?: LoadedItems) =>
		Array.isArray(value) ? value.map((item) => showFields(fields, item, files, loaded)) : [];

	return {
		kind: 'array',
		label,
		fields,
		min,
		max,
		paginate,
		schema: v.optional(schema, () => []),
		read: (value) => (Array.isArray(value) ? value.map((item) => readFields(fields, item)) : []),
		show: (value, files, loaded) => {
			if (!paginate) return showItems(value, files, loaded);
			// Only a list that was filled with a collection says which page it is.
			if (isRecord(value)) return { ...value, items: showItems(value.items, files, loaded) };

			const items = showItems(value, files, loaded);
			const total = items.length;
			return { items, total, perPage: Math.max(1, total), page: 1, pageCount: 1 };
		}
	};
}

/**
 * The first text in a set of values, to tell blocks or list items of the same kind apart. Without
 * any text, it is the first number, date or time.
 */
export function summarize(fields: Fields, data: Record<string, unknown>): string | undefined {
	const find = (kinds: Field['kind'][]) =>
		Object.entries(fields)
			.filter(([, { kind }]) => kinds.includes(kind))
			.map(([key, field]) =>
				field.kind === 'richText' ? firstLine(field.read(data[key])) : data[key]
			)
			.filter((value) => typeof value === 'string' || typeof value === 'number')
			.map(String)
			.find((value) => value.trim());

	return find(['text', 'textarea']) ?? find(['richText']) ?? find(['number', 'date', 'time']);
}

/** What is wrong with a set of values: messages by the path of their field, like `buttons.0.label`. */
export function findFieldIssues(fields: Fields, data: unknown): Record<string, string[]> {
	const { issues = [] } = v.safeParse(fieldsSchema(fields), data);
	const found: Record<string, string[]> = {};

	for (const issue of issues) (found[v.getDotPath(issue) ?? ''] ??= []).push(issue.message);
	return found;
}

/** Strict schema for a set of fields. Unknown keys are an error, to catch typos. */
export function fieldsSchema<F extends Fields>(
	fields: F
): v.GenericSchema<unknown, StoredValues<F>> {
	const entries = Object.fromEntries(
		Object.entries(fields).map(([key, field]) => [key, field.schema])
	);

	// Building the entries from a loop loses the type of each key.
	return v.strictObject(entries) as unknown as v.GenericSchema<unknown, StoredValues<F>>;
}

/** Reads saved data that may be older than the fields: fills gaps and drops what was removed. */
export function readFields<F extends Fields>(fields: F, data: unknown): StoredValues<F> {
	return mapFields(fields, data, (field, value) => field.read(value)) as StoredValues<F>;
}

/** Like `readFields`, but gives what components need instead of what is saved. */
export function showFields<F extends Fields>(
	fields: F,
	data: unknown,
	files: MediaFiles,
	loaded?: LoadedItems
): FieldValues<F> {
	return mapFields(fields, data, (field, value) =>
		field.show(value, files, loaded)
	) as FieldValues<F>;
}

/** Finds something in a set of values, lists included. */
export type FindInFields = (fields: Fields, data: unknown) => string[];

/** The ids of the files in a set of values. */
export const findMediaIds: FindInFields = (fields, data) =>
	collect(fields, data, (field, value) => {
		if (field.kind === 'image' || field.kind === 'file') return [field.read(value)].filter(Boolean);
		return field.kind === 'richText' ? findImageIds(field.read(value)) : [];
	});

/** All links in a set of values, as they are saved. */
export const findLinksIn: FindInFields = (fields, data) =>
	collect(fields, data, (field, value) => {
		if (field.kind === 'link') return [field.read(value)];
		return field.kind === 'richText' ? findLinks(field.read(value)) : [];
	}).filter(Boolean);

/** Those that lead to pages and items. */
export const findTargetLinks: FindInFields = (fields, data) =>
	findLinksIn(fields, data).filter((link) => readLinkTarget(link));

function collect(
	fields: Fields,
	data: unknown,
	find: (field: Field, value: unknown) => string[]
): string[] {
	return Object.values(
		mapFields(fields, data, (field, value) => {
			if (field.kind !== 'array') return find(field, value);
			return Array.isArray(value) ? value.flatMap((item) => collect(field.fields, item, find)) : [];
		})
	).flat();
}

function mapFields<T>(
	fields: Fields,
	data: unknown,
	map: (field: Field, value: unknown) => T
): Record<string, T> {
	const source = isRecord(data) ? data : {};

	return Object.fromEntries(
		Object.entries(fields).map(([key, field]) => [
			key,
			map(field, Object.hasOwn(source, key) ? source[key] : undefined)
		])
	);
}
