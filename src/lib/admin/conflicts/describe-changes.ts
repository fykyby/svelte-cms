import { m } from '../../paraglide/messages.js';
import { getFieldLabel } from '../../core/labels.js';
import { isShared } from '../../core/content.js';
import type { BlockDefinition } from '../../core/definitions.js';
import type { Field, Fields } from '../../core/fields.js';
import { describeColumn } from '../../core/item-lists.js';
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

/** A value in a few words. For those that are only an id, whether there is one. */
function describeValue(field: Field, value: unknown): string {
	const count = Array.isArray(value) ? value.length : 0;

	switch (field.kind) {
		case 'richText':
			return firstLine(field.read(value)) ?? m.empty();
		case 'array':
		case 'relations':
			return m.items_count({ count });
		case 'image':
		case 'file':
		case 'relation':
		case 'link':
			return value ? m.another_choice() : m.empty();
		default:
			return describeColumn(field, value) || m.empty();
	}
}

export const describeFieldConflicts = (
	fields: Fields,
	conflicts: Conflict<unknown>[]
): DescribedConflict[] =>
	conflicts.map(({ key, mine, theirs }) => {
		const field = fields[key];
		const describe = (value: unknown) => (field ? [describeValue(field, value)] : []);
		return {
			key,
			label: getFieldLabel(key, field),
			mine: describe(mine),
			theirs: describe(theirs)
		};
	});

/** What one side changed in a block. */
export function describeBlockChanges(
	definition: BlockDefinition | undefined,
	base: StoredEditorBlock | undefined,
	block: StoredEditorBlock | undefined
): string[] {
	if (!block) return [m.removed()];

	const changes: string[] = [];
	if (isShared(block)) {
		if (!base || !isShared(base) || base.shared !== block.shared) changes.push(m.a_shared_block());
	} else {
		const before: Values = base && !isShared(base) ? base.data : {};
		for (const [key, field] of Object.entries(definition?.fields ?? {})) {
			// Fields without a value are filled from a collection.
			if (!(key in block.data) || isSame(before[key], block.data[key])) continue;
			const label = getFieldLabel(key, field);
			changes.push(`${label}: ${describeValue(field, block.data[key])}`);
		}
		const connections = base && !isShared(base) ? base.connections : undefined;
		if (!isSame(connections ?? {}, block.connections ?? {})) changes.push(m.other_connections());
	}
	if (!isSame(base?.settings ?? {}, block.settings ?? {})) changes.push(m.other_settings());
	return changes;
}
