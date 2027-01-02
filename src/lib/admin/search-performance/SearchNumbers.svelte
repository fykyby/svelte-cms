<script lang="ts">
	import { Skeleton, StatCard } from '@fykyby/svelte-ui';
	import { showNumber } from '../../core/admin-numbers.js';
	import { m } from '../../paraglide/messages.js';
	import {
		getChange,
		SEARCH_PERIODS,
		type SearchPerformance,
		type SearchPeriod
	} from '../../core/search-performance.js';
	import FadeWhileLoading from './FadeWhileLoading.svelte';
	import { formatPosition, formatRate } from './format-numbers.js';

	type Report = Pick<SearchPerformance, 'total' | 'previous'>;

	interface Props {
		/** Undefined while it loads. */
		report?: Report;
		period: SearchPeriod;
		/** Between the cards, to match what is around them. */
		gap?: 'gap-4' | 'gap-6';
	}

	/** The numbers of a period, and how they changed. */
	let { report, period, gap = 'gap-4' }: Props = $props();

	const caption = $derived(m.compared_to_before({ period: SEARCH_PERIODS[period]() }));
</script>

<FadeWhileLoading value={report}>
	{#snippet children({ total, previous }: Report)}
		<div class={['grid grid-cols-2 @3xl:grid-cols-4', gap]}>
			{#each [{ label: m.clicks(), value: showNumber(total.clicks), delta: getChange(total.clicks, previous.clicks) }, { label: m.impressions(), value: showNumber(total.impressions), delta: getChange(total.impressions, previous.impressions) }, { label: m.click_rate(), value: formatRate(total), delta: getChange(total.ctr, previous.ctr) }, { label: m.average_position(), value: formatPosition(total), delta: getChange(total.position, previous.position), lowerIsBetter: true }] as { label, value, delta, lowerIsBetter } (label)}
				<StatCard.Root
					{label}
					{value}
					{lowerIsBetter}
					{delta}
					caption={delta === undefined ? undefined : caption}
				/>
			{/each}
		</div>
	{/snippet}
	{#snippet placeholder()}
		<div class={['grid grid-cols-2 @3xl:grid-cols-4', gap]}>
			<!-- As high as a card without a change, so that nothing gets smaller. -->
			{#each { length: 4 }}<Skeleton.Root class="h-30 rounded-card" />{/each}
		</div>
	{/snippet}
</FadeWhileLoading>
