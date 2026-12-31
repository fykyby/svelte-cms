<script lang="ts">
	import { StatCard } from '@fykyby/svelte-ui';
	import {
		getChange,
		SEARCH_PERIODS,
		type SearchPerformance,
		type SearchPeriod
	} from '../../core/search-performance.js';
	import { formatPosition, formatRate } from './format-numbers.js';

	interface Props {
		report: Pick<SearchPerformance, 'total' | 'previous'>;
		period: SearchPeriod;
	}

	/** The numbers of a period, and how they changed. */
	let { report, period }: Props = $props();

	const { total, previous } = $derived(report);
	const caption = $derived(`vs. ${SEARCH_PERIODS[period]} before`);
</script>

<div class="grid grid-cols-2 gap-4 @3xl:grid-cols-4">
	{#each [{ label: 'Clicks', value: total.clicks.toLocaleString(), delta: getChange(total.clicks, previous.clicks) }, { label: 'Impressions', value: total.impressions.toLocaleString(), delta: getChange(total.impressions, previous.impressions) }, { label: 'Click rate', value: formatRate(total), delta: getChange(total.ctr, previous.ctr) }, { label: 'Average position', value: formatPosition(total), delta: getChange(total.position, previous.position), lowerIsBetter: true }] as { label, value, delta, lowerIsBetter } (label)}
		<StatCard.Root
			{label}
			{value}
			{lowerIsBetter}
			{delta}
			caption={delta === undefined ? undefined : caption}
		/>
	{/each}
</div>
