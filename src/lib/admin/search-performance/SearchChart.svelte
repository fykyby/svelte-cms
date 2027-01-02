<script lang="ts">
	import { Card, Chart, Skeleton } from '@fykyby/svelte-ui';
	import { showNumber } from '../../core/admin-numbers.js';
	import { m } from '../../paraglide/messages.js';
	import {
		groupDays,
		type SearchPerformance,
		type SearchPeriod
	} from '../../core/search-performance.js';
	import FadeWhileLoading from './FadeWhileLoading.svelte';

	interface Props {
		/** Undefined while it loads. */
		report?: Pick<SearchPerformance, 'days'>;
		period: SearchPeriod;
		show: 'clicks' | 'impressions';
	}

	/** One of the numbers over the days of a period. */
	let { report, period, show }: Props = $props();

	const LABELS = { clicks: m.clicks(), impressions: m.impressions() };
	/** How many days a bar stands for, and what that is called. */
	const BARS: Record<
		SearchPeriod,
		{ size: number; label: (inputs: { numbers: string }) => string }
	> = {
		'7': { size: 1, label: m.per_day },
		'28': { size: 1, label: m.per_day },
		'91': { size: 7, label: m.per_week },
		'364': { size: 28, label: m.per_4_weeks }
	};
	const bars = $derived(BARS[period]);
	const days = $derived(groupDays(report?.days ?? [], bars.size));
	/** There is only room for some of the dates. */
	const labelled = $derived(
		new Set(
			days.filter((_, index) => index % Math.ceil(days.length / 3) === 0).map(({ date }) => date)
		)
	);
</script>

<Card.Root>
	<Card.Header><Card.Title>{bars.label({ numbers: LABELS[show] })}</Card.Title></Card.Header>
	<Card.Content>
		<FadeWhileLoading value={report}>
			<Chart.Root
				type="bar"
				data={days}
				x="date"
				series={[{ key: show, label: LABELS[show] }]}
				yAxis
				formatX={(date: string) => (labelled.has(date) ? date : '')}
				formatLabel={(date: string) => date}
				formatValue={(value: number) => showNumber(value)}
			/>
			{#snippet placeholder()}
				<Skeleton.Root class="h-64 w-full" />
			{/snippet}
		</FadeWhileLoading>
	</Card.Content>
</Card.Root>
