import { getContext, setContext } from 'svelte';
import type { ListItemsQuery } from '../../core/collections.js';
import type { AnyRelation } from '../../core/relations.js';

interface EditedItem {
	readonly id: string;
	/** The name of its collection. */
	readonly collection: string;
}

const KEY = Symbol('edited item');

/** Tells the fields in an editor which item they belong to. */
export const setEditedItem = (item: EditedItem): EditedItem => setContext(KEY, item);

/** Undefined outside the editor of an item, such as in the filters of a list. */
export const getEditedItem = (): EditedItem | undefined => getContext(KEY);

/** What to ask the list of items for, so that it says which are taken. `path` is like `tags.0.tag`. */
export function getTakenFor(
	{ unique }: AnyRelation,
	path: string,
	edited: EditedItem | undefined
): ListItemsQuery['takenFor'] {
	if (!unique || !edited) return;
	return { collection: edited.collection, path: path.replace(/\.\d+(?=\.)/g, '') };
}
