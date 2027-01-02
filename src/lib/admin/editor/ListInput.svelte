<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import { getItemLabel } from '../../core/labels.js';
	import type { CmsConfig } from '../../core/config.js';
	import {
		connectField,
		findFormats,
		findSources,
		isFixedValue,
		showsDirectly,
		type FieldConnection,
		type FixedValue
	} from '../../core/connections.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import type { Field } from '../../core/fields.js';
	import { getSourceFields, getSourceLabel } from '../../core/sources.js';
	import Choice from './Choice.svelte';
	import type { FieldIssues } from './editor-state.svelte.js';
	import FieldControl from './FieldControl.svelte';
	import FormatChoice from './FormatChoice.svelte';

	interface Props {
		config: CmsConfig;
		/** An input of the list's items. */
		field: Field;
		label: string;
		collection: CollectionDefinition;
		connection: FieldConnection | FixedValue | undefined;
		onchange: (connection: FieldConnection | FixedValue | undefined) => void;
		issues: FieldIssues;
		path: string;
	}

	/** Chooses what every item of a connected list shows in one of its inputs. */
	let { config, field, label, collection, connection, onchange, issues, path }: Props = $props();

	/** Stands for a value that is typed here, next to the keys of the item's fields. */
	const STATIC = Symbol('static');
	/** Inputs that fit next to the menu. */
	const SMALL: Field['kind'][] = ['text', 'number', 'date', 'time', 'select'];

	const fixed = $derived(connection && isFixedValue(connection) ? connection : undefined);
	const source = $derived(connection && !isFixedValue(connection) ? connection : undefined);

	/** Whether there is more than one way to show the item's field. */
	const hasFormats = $derived.by(() => {
		const shown = source && getSourceFields(collection)[source.from];
		if (!shown) return false;
		return findFormats(config, field, shown).length + (showsDirectly(field, shown) ? 1 : 0) > 1;
	});
	const isPair = $derived(hasFormats || (!!fixed && SMALL.includes(field.kind)));

	function choose(choice: string | symbol | undefined) {
		if (choice === undefined) onchange(undefined);
		else if (typeof choice === 'symbol') onchange({ value: field.read(undefined) });
		else onchange(connectField(config, field, collection, choice));
	}
</script>

<div role="group" aria-label={label} class="grid grid-cols-1 gap-2">
	<span class="text-subhead font-medium" aria-hidden="true">{label}</span>
	<div class={['grid grid-cols-1 gap-2', isPair && 'sm:grid-cols-2']}>
		<Choice
			{label}
			hideLabel
			value={fixed ? STATIC : source?.from}
			options={[
				{ value: undefined, label: field.kind === 'select' ? m.do_default() : m.none_value() },
				{ value: STATIC, label: m.static() },
				...findSources(config, field, collection).map((key) => ({
					value: key,
					label: getSourceLabel(collection, key),
					tag: getItemLabel(collection)
				}))
			]}
			onchange={choose}
			errors={connection ? undefined : issues[path]}
		/>
		{#if fixed}
			<FieldControl
				{field}
				label={field.kind === 'bool' ? m.on_state() : m.value()}
				hideLabel
				bind:value={() => fixed.value, (value) => onchange({ value })}
				{issues}
				{path}
			/>
		{:else if source && hasFormats}
			<FormatChoice {config} {field} {collection} connection={source} {onchange} />
		{/if}
	</div>
</div>
