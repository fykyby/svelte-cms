const DEFAULT = '100M';
const UNITS = { '': 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3 };
/** The database keeps sizes as 32-bit numbers. */
const HIGHEST = 2 ** 31 - 1;

/** Bytes, or text like `20M`. Undefined if it is neither. */
export function readBytes(value: string | number): number | undefined {
	const [, amount, unit = ''] = /^(\d+(?:\.\d+)?)([KMG]?)$/i.exec(String(value).trim()) ?? [];
	const bytes = Math.floor(Number(amount) * UNITS[unit.toUpperCase() as keyof typeof UNITS]);
	return bytes >= 1 ? bytes : undefined;
}

/** The same as in SvelteKit's `BODY_SIZE_LIMIT`. */
export function readUploadLimit(value: string | number = DEFAULT): number {
	const bytes = readBytes(value);

	if (!bytes || bytes > HIGHEST) {
		throw new Error(
			`createCms: \`maxUploadSize\` is "${value}". Use a size below 2G, such as "20M"`
		);
	}
	return bytes;
}
