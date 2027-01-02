<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import { Field, Select } from '@fykyby/svelte-ui';

	interface Props {
		label: string;
		value: string[];
		options: { value: string; label: string }[];
		onchange: (value: string[]) => void;
	}

	/** A menu in which any number of options can be chosen. */
	let { label, value, options, onchange }: Props = $props();

	const chosen = $derived(options.filter((option) => value.includes(option.value)));
</script>

<Field.Root class="min-w-0 grid-cols-1">
	<Field.Label>{label}</Field.Label>
	<Select.Root
		type="multiple"
		disabled={!options.length}
		bind:value={() => value, (next) => onchange(next)}
	>
		<Select.Trigger class="w-full">
			<span class={['min-w-0 truncate', !chosen.length && 'text-muted-foreground']}>
				{chosen.map(({ label }) => label).join(', ') || m.nothing_chosen()}
			</span>
		</Select.Trigger>
		<Select.Content>
			{#each options as { value, label } (value)}
				<Select.Item {value} {label}>{label}</Select.Item>
			{/each}
		</Select.Content>
	</Select.Root>
</Field.Root>
