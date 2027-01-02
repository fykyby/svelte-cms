<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { getLabel, type Label } from '../../core/labels.js';
	import type { CmsConfig } from '../../core/config.js';
	import { STATUS_LABELS } from '../../core/item-lists.js';
	import type { PageFilters } from '../../core/page-lists.js';
	import type { PageStatus } from '../../core/page-settings.js';
	import FilterMenu from '../FilterMenu.svelte';

	interface Props {
		config: CmsConfig;
		filters: PageFilters;
		onchange: (changes: PageFilters) => void;
	}

	/** One menu for each thing that pages can be filtered by. */
	let { config, filters, onchange }: Props = $props();

	const SEARCH_OPTIONS = [
		{ value: 'yes' as const, label: m.shown() },
		{ value: 'no' as const, label: m.hidden() }
	];

	const toOptions = (parts: { definition: { name: string; label: Label } }[]) =>
		parts.map(({ definition }) => ({ value: definition.name, label: getLabel(definition) }));
	const statuses = (Object.keys(STATUS_LABELS) as PageStatus[]).map((value) => ({
		value,
		label: STATUS_LABELS[value]()
	}));
</script>

<FilterMenu
	label={m.status()}
	value={filters.status}
	options={statuses}
	onchange={(status: PageStatus | undefined) => onchange({ status })}
/>
<!-- With a single layout, every page has it. -->
{#if config.layouts.length > 1}
	<FilterMenu
		label={m.layout_label()}
		value={filters.layout}
		options={toOptions(config.layouts)}
		onchange={(layout: string | undefined) => onchange({ layout })}
	/>
{/if}
<FilterMenu
	label={m.block()}
	value={filters.block}
	options={toOptions(config.blocks)}
	onchange={(block: string | undefined) => onchange({ block })}
/>
<FilterMenu
	label={m.search_engines_filter()}
	value={filters.index}
	options={SEARCH_OPTIONS}
	onchange={(index: PageFilters['index']) => onchange({ index })}
/>
{#if filters.status || filters.layout || filters.block || filters.index}
	<Button.Root
		variant="ghost"
		size="sm"
		onclick={() =>
			onchange({ status: undefined, layout: undefined, block: undefined, index: undefined })}
	>
		{m.clear_filters()}
	</Button.Root>
{/if}
