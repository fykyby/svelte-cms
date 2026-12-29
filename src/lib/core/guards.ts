export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Rules out `javascript:` and other URLs that could run code. */
const SAFE_LINK = /^(\/|#|\?|https?:\/\/|mailto:|tel:)/i;

export function isSafeLink(value: string): boolean {
	return SAFE_LINK.test(value);
}
