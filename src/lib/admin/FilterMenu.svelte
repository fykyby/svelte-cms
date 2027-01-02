<script lang="ts" generics="T extends string">
	import { m } from '../paraglide/messages.js';
	import { Button, DropdownMenu } from '@fykyby/svelte-ui';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import type { Snippet } from 'svelte';

	interface Props {
		label: string;
		/** Undefined while everything is shown. */
		value: T | undefined;
		options: { value: T; label: string }[];
		onchange: (value: T | undefined) => void;
		/** More to do, below the options. */
		children?: Snippet;
	}

	/** Filters a list by one of a few values. */
	let { label, value, options, onchange, children }: Props = $props();

	const ANY = 'any';
	const chosen = $derived(options.find((option) => option.value === value));
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button.Root {...props} variant={chosen ? 'secondary' : 'outline'} size="sm" class="max-w-64">
				<span class="truncate">{chosen ? `${label}: ${chosen.label}` : label}</span>
				<ChevronDownIcon data-icon="inline-end" />
			</Button.Root>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="start" class="w-56">
		<!-- The values of fields could be the same as the one for any of them, so they are numbered. -->
		<DropdownMenu.RadioGroup
			bind:value={
				() => (chosen ? String(options.indexOf(chosen)) : ANY),
				(index) => onchange(options[Number(index)]?.value)
			}
		>
			<DropdownMenu.RadioItem closeOnSelect value={ANY}>{m.any()}</DropdownMenu.RadioItem>
			{#each options as option, index (option.value)}
				<DropdownMenu.RadioItem closeOnSelect value={String(index)}>
					<span class="truncate">{option.label}</span>
				</DropdownMenu.RadioItem>
			{/each}
		</DropdownMenu.RadioGroup>
		{@render children?.()}
	</DropdownMenu.Content>
</DropdownMenu.Root>
