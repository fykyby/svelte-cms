import { findBlock, type CmsConfig } from '../../core/config.js';
import type { StoredBlock } from '../../core/content.js';
import type { BlockDefinition } from '../../core/definitions.js';
import { findFieldIssues, readFields } from '../../core/fields.js';

export interface EditorBlock {
	id: string;
	type: string;
	data: Record<string, unknown>;
}

/** Messages by the path of their field. */
export type FieldIssues = Record<string, string[]>;

/** The blocks being edited, and what is unsaved or wrong in them. */
export class EditorState {
	blocks = $state<EditorBlock[]>([]);
	#selected = $state<string>();
	#config: CmsConfig;
	#saved = $state('');

	/** The blocks as they are sent to the server. */
	content = $derived(JSON.stringify(this.blocks.map(({ id, type, data }) => ({ id, type, data }))));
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

		for (const { id, type, data } of this.blocks) {
			const definition = this.definition(type);
			const issues = definition ? findFieldIssues(definition.fields, data) : {};
			if (Object.keys(issues).length) found[id] = issues;
		}

		return found;
	});

	constructor(config: CmsConfig, blocks: StoredBlock[]) {
		this.#config = config;
		this.blocks = blocks.map(({ id, type, data }) => {
			const definition = this.definition(type);
			// Fills in fields that were added to the block since it was saved.
			return {
				id,
				type,
				data: definition ? readFields(definition.fields, data) : data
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

	/** Adds an empty block to the end and selects it. */
	add({ name, fields }: BlockDefinition): void {
		const id = createId();
		this.blocks.push({ id, type: name, data: readFields(fields, {}) });
		this.select(id);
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

/** `crypto.randomUUID` is missing on sites opened without HTTPS, such as over a local network. */
function createId(): string {
	return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
		byte.toString(16).padStart(2, '0')
	).join('');
}
