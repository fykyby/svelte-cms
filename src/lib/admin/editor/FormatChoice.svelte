<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import { getLabel } from '../../core/labels.js';
	import type { CmsConfig } from '../../core/config.js';
	import { findFormats, showsDirectly, type FieldConnection } from '../../core/connections.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import type { Field } from '../../core/fields.js';
	import { getSourceFields } from '../../core/sources.js';
	import Choice from './Choice.svelte';

	interface Props {
		config: CmsConfig;
		/** The connected field. */
		field: Field;
		collection: CollectionDefinition;
		connection: FieldConnection;
		onchange: (connection: FieldConnection) => void;
	}

	/** How a connected value is shown, if there is more than one way. */
	let { config, field, collection, connection, onchange }: Props = $props();

	const source = $derived(getSourceFields(collection)[connection.from]);
	const options = $derived(
		source
			? [
					...(showsDirectly(field, source) ? [{ value: undefined, label: m.as_it_is() }] : []),
					...findFormats(config, field, source).map((format) => ({
						value: format.name,
						label: getLabel(format)
					}))
				]
			: []
	);
</script>

{#if options.length > 1}
	<Choice
		label={m.format()}
		hideLabel
		value={connection.format}
		{options}
		onchange={(format: string | undefined) =>
			onchange(
				format === undefined ? { from: connection.from } : { from: connection.from, format }
			)}
	/>
{/if}
