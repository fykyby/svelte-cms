import type { CmsConfig } from '../../core/config.js';
import { isShared } from '../../core/content.js';
import type { BlockDefinition } from '../../core/definitions.js';
import type { Field, Fields } from '../../core/fields.js';
import { describeColumn } from '../../core/item-lists.js';
import { toLabel } from '../../core/labels.js';
import { isSame, type Conflict } from '../../core/merge.js';
import { firstLine } from '../../core/rich-text.js';
import type { StoredEditorBlock } from '../editor/editor-state.svelte.js';

/** Something that two editors changed, and what each of them made of it. */
export interface DescribedConflict {
	key: string;
	label: string;
	mine: string[];
	theirs: string[];
}

type Values = Record<string, unknown>;
type Locale = Pick<CmsConfig, 'locale'>;

/** A value in a few words. For those that are only an id, whether there is one. */
function describeValue(config: Locale, field: Field, value: unknown): string {
	const count = Array.isArray(value) ? value.length : 0;

	switch (field.kind) {
		case 'richText':
			return firstLine(field.read(value)) ?? 'Empty';
		case 'array':
		case 'relations':
			return count === 1 ? '1 item' : `${count} items`;
		case 'image':
		case 'file':
		case 'relation':
		case 'link':
			return value ? 'Another choice' : 'Empty';
		default:
			return describeColumn(config, field, value) || 'Empty';
	}
}

export const describeFieldConflicts = (
	config: Locale,
	fields: Fields,
	conflicts: Conflict<unknown>[]
): DescribedConflict[] =>
	conflicts.map(({ key, mine, theirs }) => {
		const field = fields[key];
		const describe = (value: unknown) => (field ? [describeValue(config, field, value)] : []);
		return {
			key,
			label: field?.label ?? toLabel(key),
			mine: describe(mine),
			theirs: describe(theirs)
		};
	});

/** What one side changed in a block. */
export function describeBlockChanges(
	config: Locale,
	definition: BlockDefinition | undefined,
	base: StoredEditorBlock | undefined,
	block: StoredEditorBlock | undefined
): string[] {
	if (!block) return ['Removed'];

	const changes: string[] = [];
	if (isShared(block)) {
		if (!base || !isShared(base) || base.shared !== block.shared) changes.push('A shared block');
	} else {
		const before: Values = base && !isShared(base) ? base.data : {};
		for (const [key, field] of Object.entries(definition?.fields ?? {})) {
			// Fields without a value are filled from a collection.
			if (!(key in block.data) || isSame(before[key], block.data[key])) continue;
			const label = field.label ?? toLabel(key);
			changes.push(`${label}: ${describeValue(config, field, block.data[key])}`);
		}
		const connections = base && !isShared(base) ? base.connections : undefined;
		if (!isSame(connections ?? {}, block.connections ?? {})) changes.push('Other connections');
	}
	if (!isSame(base?.settings ?? {}, block.settings ?? {})) changes.push('Other settings');
	return changes;
}
