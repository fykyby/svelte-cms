<script lang="ts">
	import { Button, Link, Spinner } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { showMoment } from '../../core/admin-dates.js';
	import { inspectPage } from '../../remote/admin-search-performance.remote.js';

	let { path }: { path: string } = $props();

	/** Only once someone asks, as Google has a limit for each day. */
	let asked = $state.raw<ReturnType<typeof inspectPage>>();
</script>

<section class="grid grid-cols-1 gap-3" aria-label={m.in_google()}>
	{#if !asked}
		<div>
			<Button.Root variant="outline" onclick={() => (asked = inspectPage(path))}>
				{m.check_in_google()}
			</Button.Root>
		</div>
	{:else if asked.error}
		<p class="text-subhead text-destructive-text" role="alert">{m.google_couldnt_be_asked()}</p>
	{:else if !asked.current}
		<p class="flex items-center gap-2 text-subhead text-muted-foreground" role="status">
			<Spinner.Root label="" />
			{m.asking_google()}
		</p>
	{:else if asked.current.data}
		{const { isIndexed, text, crawledAt, canonical, link } = $derived(asked.current.data)}
		<div class="grid gap-1 rounded-panel border p-4 text-subhead" role="status">
			<p class={['font-medium', isIndexed ? 'text-success-text' : 'text-warning-text']}>
				{isIndexed ? m.google_can_show_this_page() : m.google_doesnt_show_this_page()}
			</p>
			<p class="text-muted-foreground">{text}</p>
			{#if canonical}
				<p class="break-words text-muted-foreground">{m.google_shows_instead({ canonical })}</p>
			{/if}
			<p class="text-muted-foreground">
				{crawledAt
					? m.last_opened_by_google_on({ moment: showMoment(crawledAt) })
					: isIndexed
						? ''
						: m.google_never_opened_it()}
			</p>
			{#if link}
				<p><Link.Root href={link} target="_blank">{m.more_in_search_console()}</Link.Root></p>
			{/if}
		</div>
	{:else}
		<p class="text-subhead text-destructive-text" role="alert">{asked.current.problem}</p>
	{/if}
</section>
