<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import LinkIcon from '@lucide/svelte/icons/link-2';
	import UnlinkIcon from '@lucide/svelte/icons/unlink-2';
	import type { Snippet } from 'svelte';
	import type { CmsConfig } from '../../core/config.js';
	import { connectField, type FieldConnection } from '../../core/connections.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import type { Field } from '../../core/fields.js';
	import { getSourceLabel } from '../../core/sources.js';
	import ConnectMenu from './ConnectMenu.svelte';
	import FormatChoice from './FormatChoice.svelte';
	import SourceName from './SourceName.svelte';

	interface Props {
		config: CmsConfig;
		field: Field;
		label: string;
		collection: CollectionDefinition;
		/** The keys of the item's fields that this one can show. */
		sources: string[];
		/** The one it shows. Undefined if it has a value of its own. */
		connection: FieldConnection | undefined;
		onchange: (connection: FieldConnection | undefined) => void;
		/** The input for a value of its own. */
		children: Snippet;
	}

	/** A field of a block that can show a field of the item instead of what is typed in it. */
	let { config, field, label, collection, sources, connection, onchange, children }: Props =
		$props();

	const describe = (key: string) => getSourceLabel(collection, key);
</script>

{#if connection}
	<div role="group" aria-label={label} class="grid gap-2">
		<span class="text-subhead font-medium">{label}</span>
		<div class="flex flex-wrap items-center justify-between gap-3">
			<p class="flex min-w-0 items-center gap-2 text-subhead text-muted-foreground">
				<LinkIcon class="size-4 shrink-0" aria-hidden="true" />
				<SourceName label={describe(connection.from)} tag={collection.itemLabel} />
			</p>
			<Button.Root
				variant="outline"
				size="sm"
				aria-label="Disconnect {label}"
				onclick={() => onchange(undefined)}
			>
				<UnlinkIcon data-icon="inline-start" /> Disconnect
			</Button.Root>
		</div>
		<FormatChoice {config} {field} {collection} {connection} {onchange} />
	</div>
{:else}
	<!-- The label, which comes first in every kind of input, gets as high as the button next to it. -->
	<div
		class="relative [&>:first-child>:first-child]:flex [&>:first-child>:first-child]:min-h-8 [&>:first-child>:first-child]:items-center"
	>
		{@render children()}
		<!-- After the input, so that the keyboard gets there first. -->
		<div class="absolute top-0 right-0">
			<ConnectMenu
				{label}
				heading={collection.itemLabel}
				options={sources.map((key) => ({ value: key, label: describe(key) }))}
				onselect={(key: string) => onchange(connectField(config, field, collection, key))}
			/>
		</div>
	</div>
{/if}
