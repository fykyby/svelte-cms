const DEFAULT = '100M';
const UNITS = { '': 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3 };
/** The database keeps sizes as 32-bit numbers. */
const HIGHEST = 2 ** 31 - 1;

/** Bytes, or text like `20M`: the same as in SvelteKit's `BODY_SIZE_LIMIT`. */
export function readUploadLimit(value: string | number = DEFAULT): number {
	const [, amount, unit = ''] = /^(\d+(?:\.\d+)?)([KMG]?)$/i.exec(String(value).trim()) ?? [];
	const bytes = Math.floor(Number(amount) * UNITS[unit.toUpperCase() as keyof typeof UNITS]);

	if (!(bytes >= 1 && bytes <= HIGHEST)) {
		throw new Error(
			`createCms: \`maxUploadSize\` is "${value}". Use a size below 2G, such as "20M"`
		);
	}
	return bytes;
}
