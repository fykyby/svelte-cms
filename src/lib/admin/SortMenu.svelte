<script lang="ts" generics="T extends string">
	import { m } from '../paraglide/messages.js';
	import { Button, DropdownMenu } from '@fykyby/svelte-ui';
	import ArrowUpDownIcon from '@lucide/svelte/icons/arrow-up-down';
	import type { Snippet } from 'svelte';

	interface Props {
		/** What each order is called. */
		orders: Record<T, () => string>;
		value: T;
		onchange: (value: T) => void;
		/** Small next to filters, which are too. */
		size?: 'default' | 'sm';
		/** More to choose, below the orders. */
		children?: Snippet;
	}

	/** Sorts a list without headings to sort by. Only an icon on phones. */
	let { orders, value, onchange, size = 'default', children }: Props = $props();
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button.Root
				{...props}
				variant="outline"
				{size}
				title={m.sort()}
				aria-label={m.sort_orders({ orders: orders[value]() })}
				class={[
					'max-sm:px-0 max-sm:has-data-[icon=inline-start]:pl-0',
					size === 'sm' ? 'max-sm:w-8' : 'max-sm:w-10'
				]}
			>
				<ArrowUpDownIcon data-icon="inline-start" />
				<span class="max-sm:hidden">{orders[value]()}</span>
			</Button.Root>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="end" class="w-56">
		<DropdownMenu.RadioGroup bind:value={() => value, (next) => onchange(next)}>
			{#each Object.entries<() => string>(orders) as [order, label] (order)}
				<DropdownMenu.RadioItem closeOnSelect value={order}>{label()}</DropdownMenu.RadioItem>
			{/each}
		</DropdownMenu.RadioGroup>
		{@render children?.()}
	</DropdownMenu.Content>
</DropdownMenu.Root>
