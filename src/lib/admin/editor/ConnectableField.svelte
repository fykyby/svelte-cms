<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import UnlinkIcon from '@lucide/svelte/icons/unlink-2';
	import type { Snippet } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import { getItemLabel } from '../../core/labels.js';
	import type { CmsConfig } from '../../core/config.js';
	import { connectField, type FieldConnection } from '../../core/connections.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import type { Field } from '../../core/fields.js';
	import { getSourceLabel } from '../../core/sources.js';
	import ConnectMenu from './ConnectMenu.svelte';
	import FormatChoice from './FormatChoice.svelte';
	import PickerField from './PickerField.svelte';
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
	<PickerField {label}>
		{#snippet buttons()}
			<Button.Root
				variant="ghost"
				size="sm"
				aria-label={m.disconnect({ label })}
				onclick={() => onchange(undefined)}
			>
				<UnlinkIcon data-icon="inline-start" />
				{m.disconnect_field()}
			</Button.Root>
		{/snippet}
		{#snippet value()}
			<div class="p-4 text-subhead">
				<SourceName label={describe(connection.from)} tag={getItemLabel(collection)} />
			</div>
		{/snippet}
		{#snippet below()}
			<FormatChoice {config} {field} {collection} {connection} {onchange} />
		{/snippet}
	</PickerField>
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
				heading={getItemLabel(collection)}
				options={sources.map((key) => ({ value: key, label: describe(key) }))}
				onselect={(key: string) => onchange(connectField(config, field, collection, key))}
			/>
		</div>
	</div>
{/if}
