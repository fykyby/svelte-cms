<script lang="ts">
	import { Button, Link, Spinner } from '@fykyby/svelte-ui';
	import { showMoment } from '../../core/admin-dates.js';
	import { inspectPage } from '../../remote/admin-search-performance.remote.js';

	let { path }: { path: string } = $props();

	/** Only once someone asks, as Google has a limit for each day. */
	let asked = $state.raw<ReturnType<typeof inspectPage>>();
</script>

<section class="grid grid-cols-1 gap-3" aria-label="In Google">
	{#if !asked}
		<div>
			<Button.Root variant="outline" onclick={() => (asked = inspectPage(path))}>
				Check in Google
			</Button.Root>
		</div>
	{:else if asked.error}
		<p class="text-subhead text-destructive-text" role="alert">Google couldn't be asked.</p>
	{:else if !asked.current}
		<p class="flex items-center gap-2 text-subhead text-muted-foreground" role="status">
			<Spinner.Root label="" /> Asking Google…
		</p>
	{:else if asked.current.data}
		{const { isIndexed, text, crawledAt, canonical, link } = $derived(asked.current.data)}
		<div class="grid gap-1 rounded-panel border p-4 text-subhead" role="status">
			<p class={['font-medium', isIndexed ? 'text-success-text' : 'text-warning-text']}>
				{isIndexed ? 'Google can show this page' : "Google doesn't show this page"}
			</p>
			<p class="text-muted-foreground">{text}</p>
			{#if canonical}
				<p class="break-words text-muted-foreground">Google shows {canonical} instead.</p>
			{/if}
			<p class="text-muted-foreground">
				{crawledAt
					? `Last opened by Google on ${showMoment(crawledAt)}`
					: isIndexed
						? ''
						: 'Google never opened it'}
			</p>
			{#if link}
				<p><Link.Root href={link} target="_blank">More in Search Console</Link.Root></p>
			{/if}
		</div>
	{:else}
		<p class="text-subhead text-destructive-text" role="alert">{asked.current.problem}</p>
	{/if}
</section>
