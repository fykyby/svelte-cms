import { findFieldIssues, readFields, type Fields } from './fields.js';
import { findItemsFields } from './items.js';

/**
 * Reads the settings of a block, but keeps only those that differ from the defaults. The rest
 * doesn't need to be saved, and it shows what someone has changed.
 */
export function readSettings(fields: Fields, saved: unknown): Record<string, unknown> {
	const defaults = readFields(fields, {});
	return Object.fromEntries(
		Object.entries(readFields(fields, saved)).filter(
			([key, value]) => JSON.stringify(value) !== JSON.stringify(defaults[key])
		)
	);
}

/** Nobody has to open the settings, so a block must work with their defaults. */
export function assertSettings(block: string, fields: Fields, settings: Fields): void {
	if (!Object.keys(settings).length) return;

	if (Object.hasOwn(fields, 'settings')) {
		throw new Error(`Block "${block}": its settings take the place of the field "settings"`);
	}
	if (findItemsFields(settings).length) {
		throw new Error(`Block "${block}": settings can't have an \`items\` field`);
	}
	const [wrong] = Object.keys(findFieldIssues(settings, readFields(settings, {})));
	if (wrong !== undefined) {
		throw new Error(`Block "${block}": the setting "${wrong}" can't be required`);
	}
}
