import { isRecord } from './guards.js';

type Values = Record<string, unknown>;

/**
 * Changes saved content to fit the fields of a newer version. It runs in the database once, for
 * drafts and for what is live. The functions have to give the same result every time, and can't have
 * secrets or server code, as the config is also sent to the browser.
 */
export interface Migration {
	/**
	 * Fields with another name now, like `{ title: 'heading' }`. What editors connected to them stays
	 * connected. Goes before `data`. Only for the fields of the definition itself, not those in an
	 * `array()`.
	 */
	rename?: Readonly<Record<string, string>>;
	/** Returns all values that should be saved. What it gets can be from before some fields existed. */
	data?(this: void, data: Values): Values;
}

export interface BlockMigration extends Migration {
	/** Like `data`, for the settings. It only gets those that differ from the defaults. */
	settings?(this: void, settings: Values): Values;
}

/**
 * By the version that they lead to. Content starts with version 1, so the first migration is `2`.
 * Never remove one, or use its number again.
 */
export type Migrations<M extends Migration = Migration> = Readonly<Record<number, M>>;

/** A definition, as far as its migrations need it. */
interface Migrated {
	name: string;
	version: number;
	migrations?: Migrations<BlockMigration>;
}

/** The version of a definition: the one that its last migration leads to. */
export function getLatestVersion(name: string, migrations: Migrations = {}): number {
	const versions = Object.keys(migrations).map(Number);
	// A gap is a typo or a migration that was removed, and older content would need that one.
	if (versions.some((version, index) => version !== index + 2)) {
		throw new Error(`"${name}": its migrations have to be numbered 2, 3, 4 and so on`);
	}
	return versions.length + 1;
}

/** Content from before versions were saved counts as the first one. */
const getSteps = ({ version: latest, migrations = {} }: Migrated, version = 1): BlockMigration[] =>
	Object.entries(migrations).flatMap(([key, step]) =>
		Number(key) > version && Number(key) <= latest ? [step] : []
	);

/**
 * Brings the fields of saved content up to date, and the connections that fill them. Returns the same
 * object if there is nothing to do. Throws if a migration does.
 */
export function migrateContent<
	C extends { version?: number; data: Values; connections?: Record<string, unknown> }
>(definition: Migrated, content: C): C {
	if ((content.version ?? 1) >= definition.version) return content;

	// A copy, as migrations may change what they get.
	let { data, connections } = structuredClone({
		data: content.data,
		connections: content.connections
	});
	for (const { rename = {}, data: change } of getSteps(definition, content.version)) {
		data = renameKeys(data, rename);
		connections = connections && renameKeys(connections, rename);
		if (change) data = checkValues(change(data));
	}
	return {
		...content,
		version: definition.version,
		data,
		...(connections ? { connections } : {})
	};
}

/** Brings the settings of a block up to date. They have the version of their place on the page. */
export function migrateSettings(
	definition: Migrated,
	version: number | undefined,
	settings: Values = {}
): Values {
	return getSteps(definition, version).reduce(
		(values, { settings: change }) => (change ? checkValues(change(values)) : values),
		structuredClone(settings)
	);
}

/**
 * The name that a field has now. Content that points to it from elsewhere, such as the connections of
 * a page, can still have an older one.
 */
export function getCurrentKey(
	{ fields, migrations = {} }: { fields: object; migrations?: Migrations },
	key: string
): string {
	// Another field can have got the old name since.
	if (Object.hasOwn(fields, key)) return key;
	return Object.values(migrations).reduce(
		(current, { rename = {} }) => getNewKey(rename, current),
		key
	);
}

const getNewKey = (rename: Readonly<Record<string, string>>, key: string): string =>
	(Object.hasOwn(rename, key) ? rename[key] : undefined) ?? key;

/** A renamed value replaces one that already has its new name. */
function renameKeys<T>(
	values: Record<string, T>,
	rename: Readonly<Record<string, string>>
): Record<string, T> {
	const entries = Object.entries(values);
	const isRenamed = ([key]: [string, T]) => Object.hasOwn(rename, key);
	return Object.fromEntries([
		...entries.filter((entry) => !isRenamed(entry)),
		...entries.filter(isRenamed).map(([key, value]): [string, T] => [getNewKey(rename, key), value])
	]);
}

function checkValues(values: unknown): Values {
	if (!isRecord(values)) throw new TypeError('A migration has to return the values to save');
	return values;
}
