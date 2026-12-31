<script lang="ts">
	import { Alert, Button, Dialog, Spinner } from '@fykyby/svelte-ui';
	import { SEARCH_PATH } from '../../core/paths.js';
	import { writeSearchQuery } from '../../core/search-performance.js';
	import { getSearchPerformance } from '../../remote/admin-search.remote.js';
	import DialogScroll from '../DialogScroll.svelte';
	import IndexStatus from './IndexStatus.svelte';
	import SearchNumbers from './SearchNumbers.svelte';
	import SearchTable from './SearchTable.svelte';

	/** How people find one page in Google. */
	let { path, onclose }: { path: string; onclose: () => void } = $props();

	const period = '28';
	let open = $state(true);
	// Not awaited, so that the dialog opens at once.
	const report = $derived(getSearchPerformance({ period, path }));
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-2xl">
		<Dialog.Header>
			<Dialog.Title>In Google</Dialog.Title>
			<Dialog.Description>
				How people found {path} in the last 28 days with final numbers.
			</Dialog.Description>
		</Dialog.Header>
		<DialogScroll>
			<IndexStatus {path} />
			{#if report.error}
				<p class="text-subhead text-destructive-text" role="alert">
					The numbers couldn't be loaded.
				</p>
			{:else if !report.current}
				<p class="flex items-center gap-2 text-subhead text-muted-foreground" role="status">
					<Spinner.Root label="" /> Loading the numbers…
				</p>
			{:else if report.current.data}
				<div class="@container grid grid-cols-1 gap-4">
					<SearchNumbers report={report.current.data} {period} />
					<SearchTable label="Phrase" rows={report.current.data.phrases.slice(0, 10)} />
				</div>
			{:else}
				<Alert.Root variant="destructive" role="alert">
					<Alert.Title>{report.current.problem}</Alert.Title>
				</Alert.Root>
			{/if}
		</DialogScroll>
		{#if report.current?.data}
			<Dialog.Footer>
				<Button.Root variant="outline" href={SEARCH_PATH + writeSearchQuery({ period, path })}>
					More
				</Button.Root>
			</Dialog.Footer>
		{/if}
	</Dialog.Content>
</Dialog.Root>
