import { findBlock, type CmsConfig } from '../../core/config.js';
import {
	findConnectionIssues,
	matchConnections,
	omitConnected,
	readConnections,
	type Connections
} from '../../core/connections.js';
import { isShared, type PageBlock, type SharedReference } from '../../core/content.js';
import type { BlockDefinition, CollectionDefinition } from '../../core/definitions.js';
import { findFieldIssues, readFields } from '../../core/fields.js';
import { readSettings } from '../../core/settings.js';

/** A block with its own content, which is edited here. */
export interface OwnBlock {
	id: string;
	type: string;
	data: Record<string, unknown>;
	/** The fields that are filled from a collection. What was typed in them stays here until it is saved. */
	connections: Connections;
	/** Those that differ from the defaults. */
	settings: Record<string, unknown>;
}

export type EditorBlock = OwnBlock | Required<SharedReference>;

/** Messages by the path of their field. */
export type FieldIssues = Record<string, string[]>;

/** The blocks being edited, and what is unsaved or wrong in them. */
export class EditorState {
	blocks = $state<EditorBlock[]>([]);
	#selected = $state<string>();
	#config: CmsConfig;
	#collection: CollectionDefinition | undefined;
	#saved = $state('');

	/** The blocks as they are sent to the server. */
	content = $derived(
		JSON.stringify(
			this.blocks.map((block) =>
				isShared(block)
					? { id: block.id, shared: block.shared, ...pickFilled({ settings: block.settings }) }
					: {
							id: block.id,
							type: block.type,
							data: omitConnected(block.data, block.connections),
							...pickFilled({ connections: block.connections, settings: block.settings })
						}
			)
		)
	);
	unsaved = $derived(this.content !== this.#saved);

	/** Which block's form is open. The first one, until another is selected. */
	index = $derived(
		Math.max(
			0,
			this.blocks.findIndex(({ id }) => id === this.#selected)
		)
	);

	/** What is wrong, by the id of the block. Blocks without mistakes aren't in it. */
	issues = $derived.by(() => {
		const found: Record<string, FieldIssues> = {};

		for (const block of this.blocks) {
			if (isShared(block)) continue;
			const { id, type, data, connections } = block;
			const definition = this.definition(type);
			const issues = definition
				? {
						...findFieldIssues(
							omitConnected(definition.fields, connections),
							omitConnected(data, connections)
						),
						...findConnectionIssues(definition.fields, connections)
					}
				: {};
			if (Object.keys(issues).length) found[id] = issues;
		}

		return found;
	});

	/** `collection` is the one whose items the page shows. */
	constructor(config: CmsConfig, blocks: PageBlock[], collection?: CollectionDefinition) {
		this.#config = config;
		this.#collection = collection;
		this.blocks = blocks.map((block): EditorBlock => {
			const { settings = {} } = block;
			if (isShared(block)) return { ...block, settings };
			const { id, type, data, connections } = block;
			const definition = this.definition(type);
			// Fills in fields that were added to the block since it was saved.
			return {
				id,
				type,
				data: definition ? readFields(definition.fields, data) : data,
				connections: definition
					? readConnections(config, definition.fields, collection, connections)
					: {},
				settings: definition ? readSettings(definition.settings, settings) : settings
			};
		});
		this.#saved = this.content;
	}

	/** Undefined if the block was removed from the config. */
	definition(type: string): BlockDefinition | undefined {
		return findBlock(this.#config, type)?.definition;
	}

	select(id: string): void {
		this.#selected = id;
	}

	/**
	 * Adds an empty block to the end and selects it. Its fields are connected to those of the item
	 * with the same name.
	 */
	add({ name, fields }: BlockDefinition): void {
		const id = createId();
		this.blocks.push({
			id,
			type: name,
			data: readFields(fields, {}),
			connections: this.#collection ? matchConnections(this.#config, fields, this.#collection) : {},
			settings: {}
		});
		this.select(id);
	}

	/** Adds a shared block to the end and selects it. */
	addShared(shared: string): void {
		const id = createId();
		this.blocks.push({ id, shared, settings: {} });
		this.select(id);
	}

	/** Adds a copy of a block below it and selects it. A shared block stays shared. */
	duplicate(index: number): void {
		const block = this.blocks[index];
		if (!block) return;
		const copy: EditorBlock = { ...$state.snapshot(block), id: createId() };
		this.blocks.splice(index + 1, 0, copy);
		this.select(copy.id);
	}

	/** Changes how a block looks in its place on the page. */
	changeSettings(id: string, settings: Record<string, unknown>): void {
		const block = this.blocks.find((block) => block.id === id);
		if (block) block.settings = settings;
	}

	/** Uses a shared block instead of the content of its own that a block has. The settings stay. */
	share(id: string, shared: string): void {
		this.#replace(id, (settings) => ({ id, shared, settings }));
	}

	/** Gives the page its own copy of a shared block. The settings stay. */
	detach(id: string, type: string, data: Record<string, unknown>): void {
		const definition = this.definition(type);
		this.#replace(id, (settings) => ({
			id,
			type,
			data: definition ? readFields(definition.fields, data) : data,
			connections: {},
			settings: definition ? readSettings(definition.settings, settings) : settings
		}));
	}

	#replace(id: string, change: (settings: EditorBlock['settings']) => EditorBlock): void {
		const index = this.blocks.findIndex((block) => block.id === id);
		const block = this.blocks[index];
		if (block) this.blocks[index] = change(block.settings);
	}

	/** If the block was selected, the one that takes its place is next. */
	remove(index: number): void {
		const next = this.blocks[index + 1] ?? this.blocks[index - 1];
		if (index === this.index && next) this.select(next.id);
		this.blocks.splice(index, 1);
	}

	/** Selects a block with mistakes, unless one is selected already. Returns whether there are any. */
	revealIssues(): boolean {
		const wrong = this.blocks.filter(({ id }) => this.issues[id]);
		const [first] = wrong;
		if (!first) return false;

		if (!wrong.some(({ id }) => id === this.blocks[this.index]?.id)) this.select(first.id);
		return true;
	}

	/** Call it with the `content` that was sent, as more may have changed since. */
	markSaved(content: string): void {
		this.#saved = content;
	}
}

/** Leaves out the empty ones. */
const pickFilled = (values: Record<string, Record<string, unknown>>) =>
	Object.fromEntries(Object.entries(values).filter(([, value]) => Object.keys(value).length));

/** `crypto.randomUUID` is missing on sites opened without HTTPS, such as over a local network. */
function createId(): string {
	return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
		byte.toString(16).padStart(2, '0')
	).join('');
}
