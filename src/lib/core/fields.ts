import * as v from 'valibot';
import type { CmsFile, CmsImage } from './media.js';

interface FieldOptions {
	/** Shown above the field in the admin panel. Defaults to one made from the field's key. */
	label?: string;
}

/** Files of the media library by their id, for the fields that show them. */
export type MediaFiles = ReadonlyMap<string, CmsFile>;

/** `Value` is what is saved and edited, `Shown` is what components get. */
interface BaseField<Value, Shown = Value> {
	label?: string;
	/** Strict check of content that goes live. */
	schema: v.GenericSchema<unknown, Value>;
	/**
	 * Lenient read, used for drafts. Anything of the wrong type becomes the default value, but text
	 * that isn't allowed stays, so that it can be corrected.
	 */
	read: (value: unknown) => Value;
	/** Lenient read, used when content is shown. Never gives anything that isn't allowed. */
	show: (value: unknown, files: MediaFiles) => Shown;
}

export interface TextField extends BaseField<string> {
	kind: 'text' | 'textarea' | 'link';
	required: boolean;
}

export interface SelectField<Option extends string = string> extends BaseField<Option> {
	kind: 'select';
	options: readonly Option[];
}

/** Saves the id of a file in the media library. */
interface MediaField<Kind extends string, Shown> extends BaseField<string, Shown | undefined> {
	kind: Kind;
	required: boolean;
}

export type ImageField = MediaField<'image', CmsImage>;
export type FileField = MediaField<'file', CmsFile>;

export interface ArrayField<Value = unknown, Shown = unknown> extends BaseField<Value[], Shown[]> {
	kind: 'array';
	fields: Fields;
}

export type Field = TextField | SelectField | ImageField | FileField | ArrayField;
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
		v.check((value) => !required || value.trim() !== '', 'This field is required'),
		v.check((value) => value === '' || isAllowed(value), 'This value is not allowed')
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

/** Rules out `javascript:` and other URLs that could run code. */
const SAFE_LINK = /^(\/|#|\?|https?:\/\/|mailto:|tel:)/i;

/** A path on the site, an anchor, a web address, or a `mailto:` or `tel:` link. */
export function link(options: TextOptions = {}): TextField {
	return textField('link', options, (value) => SAFE_LINK.test(value));
}

/** One of a fixed list of options. The first one is the default. */
export function select<const Option extends string>(
	options: readonly [Option, ...Option[]],
	{ label }: FieldOptions = {}
): SelectField<Option> {
	const [fallback] = options;
	const read = (value: unknown) => options.find((option) => option === value) ?? fallback;

	return {
		kind: 'select',
		label,
		options,
		schema: v.optional(v.picklist(options), () => fallback),
		read,
		show: read
	};
}

function mediaField<Kind extends string, Shown>(
	kind: Kind,
	{ label, required = false }: TextOptions,
	message: string,
	pick: (file: CmsFile | undefined) => Shown | undefined
): MediaField<Kind, Shown> {
	const read = (value: unknown) => (typeof value === 'string' ? value : '');
	const schema = v.pipe(
		v.string(),
		v.check((value) => !required || value !== '', message),
		v.check((value) => value === '' || v.is(v.pipe(v.string(), v.uuid()), value), message)
	);

	return {
		kind,
		label,
		required,
		schema: required ? schema : v.optional(schema, ''),
		read,
		show: (value, files) => pick(files.get(read(value)))
	};
}

/**
 * An image from the media library. Components get its attributes, so `<img {...image} sizes="…">`
 * works. It is undefined if none is chosen, and also when it was deleted, even if it is required.
 */
export function image(options: TextOptions = {}): ImageField {
	return mediaField('image', options, 'Choose an image', (file) => file?.image);
}

/**
 * Any file from the media library, images included. Components get its `url`, `name`, `type` and
 * `size`. Like an image, it can always be undefined.
 */
export function file(options: TextOptions = {}): FileField {
	return mediaField('file', options, 'Choose a file', (file) => file);
}

/** A list of items that all have the same fields. */
export function array<F extends Fields>(
	fields: F,
	{ label }: FieldOptions = {}
): ArrayField<StoredValues<F>, FieldValues<F>> {
	return {
		kind: 'array',
		label,
		fields,
		schema: v.optional(v.array(fieldsSchema(fields)), () => []),
		read: (value) => (Array.isArray(value) ? value.map((item) => readFields(fields, item)) : []),
		show: (value, files) =>
			Array.isArray(value) ? value.map((item) => showFields(fields, item, files)) : []
	};
}

/** The first text in a set of values, to tell blocks or list items of the same kind apart. */
export function summarize(fields: Fields, data: Record<string, unknown>): string | undefined {
	for (const [key, { kind }] of Object.entries(fields)) {
		const value = data[key];
		if ((kind === 'text' || kind === 'textarea') && typeof value === 'string' && value.trim()) {
			return value;
		}
	}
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
	files: MediaFiles
): FieldValues<F> {
	return mapFields(fields, data, (field, value) => field.show(value, files)) as FieldValues<F>;
}

/** The ids of the files in a set of values, lists included. */
export function findMediaIds(fields: Fields, data: unknown): string[] {
	return Object.values(
		mapFields(fields, data, (field, value) => {
			if (field.kind === 'image' || field.kind === 'file')
				return [field.read(value)].filter(Boolean);
			if (field.kind !== 'array' || !Array.isArray(value)) return [];
			return value.flatMap((item) => findMediaIds(field.fields, item));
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

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}
