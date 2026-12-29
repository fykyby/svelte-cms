import type { Component } from 'svelte';
import type { BlockDefinition, BlockProps, LayoutDefinition, LayoutProps } from './definitions.js';

/** Once registered, a component's exact props are no longer known. */
type AnyComponent = Component<Record<string, unknown>>;

export interface RegisteredBlock {
	definition: BlockDefinition;
	component: AnyComponent;
}

export interface RegisteredLayout {
	definition: LayoutDefinition;
	component: AnyComponent;
}

export interface CmsConfig {
	blocks: RegisteredBlock[];
	layouts: RegisteredLayout[];
}

/** Pairs a block with its component. The component can only use props the block's fields provide. */
export function block<D extends BlockDefinition>(
	definition: D,
	component: Component<BlockProps<D>>
): RegisteredBlock {
	return { definition, component: component as unknown as AnyComponent };
}

/** Pairs a layout with its component. */
export function layout<D extends LayoutDefinition>(
	definition: D,
	component: Component<LayoutProps<D>>
): RegisteredLayout {
	return { definition, component: component as unknown as AnyComponent };
}

export function defineConfig(config: CmsConfig): CmsConfig {
	assertUniqueNames('block', config.blocks);
	assertUniqueNames('layout', config.layouts);
	return config;
}

export function findBlock(config: CmsConfig, name: string): RegisteredBlock | undefined {
	return config.blocks.find(({ definition }) => definition.name === name);
}

export function findLayout(config: CmsConfig, name: string): RegisteredLayout | undefined {
	return config.layouts.find(({ definition }) => definition.name === name);
}

function assertUniqueNames(kind: string, items: { definition: { name: string } }[]) {
	const names = new Set<string>();

	for (const { definition } of items) {
		if (names.has(definition.name)) {
			throw new Error(`CMS config: two ${kind}s are named "${definition.name}"`);
		}
		names.add(definition.name);
	}
}
