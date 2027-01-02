<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import SlidersIcon from '@lucide/svelte/icons/sliders-horizontal';
	import { m } from '../../paraglide/messages.js';
	import type { BlockDefinition } from '../../core/definitions.js';
	import { readSettings } from '../../core/settings.js';

	interface Props {
		/** What the block is called here. */
		label: string;
		definition: BlockDefinition;
		settings: Record<string, unknown>;
		onclick: () => void;
	}

	/** Opens the settings of a block, if it has any. Says how many were changed. */
	let { label, definition, settings, onclick }: Props = $props();

	const changed = $derived(Object.keys(readSettings(definition.settings, settings)).length);
</script>

{#if Object.keys(definition.settings).length}
	<Button.Root
		variant="outline"
		size="sm"
		aria-label={changed
			? m.settings_of_changed({ label, count: changed })
			: m.settings_of({ label })}
		{onclick}
	>
		<SlidersIcon data-icon="inline-start" />
		{m.settings()}
		{#if changed}
			<span class="text-muted-foreground tabular-nums">{changed}</span>
		{/if}
	</Button.Root>
{/if}
