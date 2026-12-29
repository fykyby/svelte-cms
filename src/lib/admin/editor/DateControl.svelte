<script lang="ts">
	import { DateInput, TimeInput } from '@fykyby/svelte-ui';
	import { parseDate, parseTime } from '@internationalized/date';
	import { onMount } from 'svelte';

	interface Props {
		kind: 'date' | 'time';
		/** `2026-05-31` or `09:30`. Empty if nothing is chosen, or only a part of it. */
		value: string;
	}

	let { kind, value = $bindable() }: Props = $props();

	const date = $derived(kind === 'date' && value ? parseDate(value) : undefined);
	const time = $derived(kind === 'time' && value ? parseTime(value) : undefined);

	/** Decides the order of the parts, and if there are 12 or 24 hours. The server doesn't know it. */
	let locale = $state<string>();
	onMount(() => {
		locale = navigator.language;
	});
</script>

<!-- The inputs keep the order of the locale they start with. -->
{#key locale}
	{#if kind === 'date'}
		<DateInput.Root {locale} bind:value={() => date, (next) => (value = next?.toString() ?? '')} />
	{:else}
		<!-- Its seconds are left out. -->
		<TimeInput.Root
			{locale}
			bind:value={() => time, (next) => (value = next?.toString().slice(0, 5) ?? '')}
		/>
	{/if}
{/key}
