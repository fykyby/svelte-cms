import * as v from 'valibot';

interface FieldOptions {
	/** Shown above the field in the admin panel. Defaults to one made from the field's key. */
	label?: string;
}

interface BaseField<Value> {
	label?: string;
	/** Strict check, used when content is saved. */
	schema: v.GenericSchema<unknown, Value>;
	/** Lenient read, used when content is shown. Anything unusable becomes the default value. */
	read: (value: unknown) => Value;
}

export interface TextField extends BaseField<string> {
	kind: 'text' | 'textarea' | 'link';
	required: boolean;
}

export interface SelectField<Option extends string = string> extends BaseField<Option> {
	kind: 'select';
	options: readonly Option[];
}

export interface ArrayField<Value = unknown> extends BaseField<Value[]> {
	kind: 'array';
	fields: Fields;
}

export type Field = TextField | SelectField | ArrayField;
export type Fields = Record<string, Field>;

/** The data a set of fields describes. */
export type FieldValues<F extends Fields> = {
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

	return {
		kind,
		label,
		required,
		schema: required ? schema : v.optional(schema, ''),
		read: (value) => (typeof value === 'string' && isAllowed(value) ? value : '')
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

	return {
		kind: 'select',
		label,
		options,
		schema: v.optional(v.picklist(options), () => fallback),
		read: (value) => options.find((option) => option === value) ?? fallback
	};
}

/** A list of items that all have the same fields. */
export function array<F extends Fields>(
	fields: F,
	{ label }: FieldOptions = {}
): ArrayField<FieldValues<F>> {
	return {
		kind: 'array',
		label,
		fields,
		schema: v.optional(v.array(fieldsSchema(fields)), () => []),
		read: (value) => (Array.isArray(value) ? value.map((item) => readFields(fields, item)) : [])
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
): v.GenericSchema<unknown, FieldValues<F>> {
	const entries = Object.fromEntries(
		Object.entries(fields).map(([key, field]) => [key, field.schema])
	);

	// Building the entries from a loop loses the type of each key.
	return v.strictObject(entries) as unknown as v.GenericSchema<unknown, FieldValues<F>>;
}

/** Reads saved data that may be older than the fields: fills gaps and drops what was removed. */
export function readFields<F extends Fields>(fields: F, data: unknown): FieldValues<F> {
	const source = isRecord(data) ? data : {};

	return Object.fromEntries(
		Object.entries(fields).map(([key, field]) => [
			key,
			field.read(Object.hasOwn(source, key) ? source[key] : undefined)
		])
	) as FieldValues<F>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}
