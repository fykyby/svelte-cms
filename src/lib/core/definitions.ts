import type { Snippet } from 'svelte';
import type { Fields, FieldValues } from './fields.js';

interface DefinitionOptions<F extends Fields> {
	/** Saved with the content, so changing it disconnects content that already exists. */
	name: string;
	/** Shown in the admin panel. */
	label: string;
	/** Raise it when a change to the fields makes saved content outdated. Defaults to 1. */
	version?: number;
	fields: F;
}

interface Definition<F extends Fields> extends DefinitionOptions<F> {
	version: number;
}

export interface BlockDefinition<F extends Fields = Fields> extends Definition<F> {
	type: 'block';
}

interface LayoutOptions<F extends Fields> extends DefinitionOptions<F> {
	/**
	 * The title for browsers and search engines, such as the page's title followed by the site's name.
	 * Without it, the page's title is used as it is.
	 */
	title?(pageTitle: string, content: FieldValues<F>): string;
}

export interface LayoutDefinition<F extends Fields = Fields> extends LayoutOptions<F> {
	version: number;
	type: 'layout';
}

/** Describes a page section. Pair it with a component using `block` in the config. */
export function defineBlock<F extends Fields>(options: DefinitionOptions<F>): BlockDefinition<F> {
	return { version: 1, ...options, type: 'block' };
}

/** Describes what surrounds a page's blocks. Pair it with a component using `layout`. */
export function defineLayout<F extends Fields>(options: LayoutOptions<F>): LayoutDefinition<F> {
	return { version: 1, ...options, type: 'layout' };
}

/** Props of a block's component: `BlockProps<typeof hero>`. */
export type BlockProps<D extends BlockDefinition> = FieldValues<D['fields']>;

/** Props of a layout's component. `children` is the page's blocks. */
export type LayoutProps<D extends LayoutDefinition> = FieldValues<D['fields']> & {
	children: Snippet;
};
