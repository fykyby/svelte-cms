import { SvelteSet } from 'svelte/reactivity';

/**
 * The rows that someone checked in a table. Only those that it shows now count, so that nobody changes
 * a row without seeing it.
 */
export class Selection<Row extends { id: string }> {
	#getRows: () => Row[];
	#getList: () => unknown;
	/** Starts again with every other search, filter or page of the list. */
	#ids = $derived.by(() => {
		this.#getList();
		return new SvelteSet<string>();
	});
	/** Those that are checked, in the order of the table. */
	readonly rows = $derived.by(() => this.#getRows().filter(({ id }) => this.#ids.has(id)));

	/** `getList` returns something else whenever another part of the list is opened. */
	constructor(getRows: () => Row[], getList: () => unknown) {
		this.#getRows = getRows;
		this.#getList = getList;
	}

	get isAll(): boolean {
		return this.rows.length > 0 && this.rows.length === this.#getRows().length;
	}

	has(row: Row): boolean {
		return this.#ids.has(row.id);
	}

	set(row: Row, selected: boolean): void {
		if (selected) this.#ids.add(row.id);
		else this.#ids.delete(row.id);
	}

	setAll(selected: boolean): void {
		this.only(selected ? this.#getRows().map(({ id }) => id) : []);
	}

	/** Selects these, and nothing else. */
	only(ids: string[]): void {
		this.#ids.clear();
		for (const id of ids) this.#ids.add(id);
	}
}
