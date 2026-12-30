import type { CollectionDefinition } from '../../core/definitions.js';
import { findColumns } from '../../core/item-lists.js';

const storageKey = ({ name }: CollectionDefinition) => `cms:columns:${name}`;

/** The columns that were chosen in this browser, without those that no longer exist. */
export function loadColumns(collection: CollectionDefinition): string[] | undefined {
	try {
		const saved: unknown = JSON.parse(localStorage.getItem(storageKey(collection)) ?? 'null');
		if (!Array.isArray(saved)) return;
		return findColumns(collection).filter((key) => saved.includes(key));
	} catch {
		// Without storage, such as in some private windows, the list starts with the default ones.
	}
}

export function saveColumns(collection: CollectionDefinition, columns: string[]): void {
	try {
		localStorage.setItem(storageKey(collection), JSON.stringify(columns));
	} catch {
		// They still change until the page is closed.
	}
}
