<script lang="ts" generics="Value extends string | symbol | undefined">
	import { Field, Select } from '@fykyby/svelte-ui';
	import SourceName from './SourceName.svelte';

	interface Props {
		label: string;
		/** Only for screen readers, when something else already says what it is. */
		hideLabel?: boolean;
		value: Value;
		/** `tag` is where an option comes from. */
		options: { value: Value; label: string; tag?: string }[];
		onchange: (value: Value) => void;
		errors?: string[];
	}

	let { label, hideLabel = false, value, options, onchange, errors }: Props = $props();

	// The select only takes text, and one of the options can be undefined.
	const selected = $derived(options.findIndex((option) => option.value === value));

	function choose(index: string) {
		const option = options[Number(index)];
		if (option) onchange(option.value);
	}
</script>

<!-- Long options are cut off instead of widening the form. -->
<Field.Root class="min-w-0 grid-cols-1">
	<Field.Label class={hideLabel ? 'sr-only' : undefined}>{label}</Field.Label>
	<Select.Root type="single" bind:value={() => String(selected), choose}>
		<Select.Trigger class="w-full">
			{#if options[selected]}<SourceName {...options[selected]} />{/if}
		</Select.Trigger>
		<Select.Content>
			{#each options as option, index (index)}
				<Select.Item value={String(index)} label={option.label}>
					<SourceName {...option} />
				</Select.Item>
			{/each}
		</Select.Content>
	</Select.Root>
	<Field.Error {errors} />
</Field.Root>
