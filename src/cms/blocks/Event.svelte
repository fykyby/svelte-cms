<script lang="ts">
	import { Timeline } from '@fykyby/svelte-ui';
	import type { BlockProps } from '#lib/index.ts';
	import Anchor from '../components/Anchor.svelte';
	import { sectionProps } from '../section.ts';
	import type { event } from './event.ts';

	let { title, date, online, price, program, settings }: BlockProps<typeof event> = $props();

	const day = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' });
	const euros = new Intl.NumberFormat('en', { style: 'currency', currency: 'EUR' });

	const details = $derived([
		date && day.format(new Date(date)),
		online && 'Online',
		price !== undefined && (price === 0 ? 'Free' : euros.format(price))
	]);
</script>

<Anchor name={settings.anchor} />
<Timeline.Root
	{title}
	{...sectionProps(settings)}
	description={details.filter(Boolean).join(' · ') || undefined}
	entries={program.map(({ time, title }) => ({ date: time, datetime: time, title }))}
/>
