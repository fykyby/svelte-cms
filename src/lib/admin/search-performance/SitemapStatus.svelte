<script lang="ts">
	import { Button, toast } from '@fykyby/svelte-ui';
	import { showDate } from '../../core/admin-dates.js';
	import { SITEMAP_PATH } from '../../core/paths.js';
	import { getSitemapStatus, submitSitemap } from '../../remote/admin-search-performance.remote.js';
	import { getCurrentUser } from '../../remote/auth.remote.js';

	/** Whether Google knows the sitemap. */
	const status = getSitemapStatus();
	const user = $derived(await getCurrentUser());

	const form = submitSitemap.enhance(async (form) => {
		if (!(await form.submit().updates()) || !submitSitemap.result) return;
		const { problem } = submitSitemap.result;
		if (problem) toast.error('The sitemap was not submitted', { description: problem });
		else toast.success('Sitemap submitted to Google');
	});

	const text = $derived.by(() => {
		if (status.error) return "Google couldn't be asked.";
		if (!status.current) return 'Asking Google…';
		const { data, problem } = status.current;
		if (problem !== undefined) return problem;
		if (!data) return 'Google was never told about it.';
		const { readAt, submittedAt, errors, warnings } = data;
		if (!readAt)
			return `Submitted${submittedAt ? ` on ${showDate(submittedAt)}` : ''}, but Google hasn't read it yet.`;
		return `Read by Google on ${showDate(readAt)}, with ${errors} errors and ${warnings} warnings.`;
	});
</script>

<section class="flex flex-wrap items-center justify-between gap-4 rounded-panel border p-4">
	<div class="grid gap-1">
		<h2 class="text-subhead font-medium">Sitemap</h2>
		<p class="text-subhead text-muted-foreground">{SITEMAP_PATH}: {text}</p>
	</div>
	{#if user?.role === 'admin'}
		<form {...form}>
			<Button.Root type="submit" variant="outline" loading={!!submitSitemap.pending}>
				{status.current?.data ? 'Submit again' : 'Submit to Google'}
			</Button.Root>
		</form>
	{/if}
</section>
