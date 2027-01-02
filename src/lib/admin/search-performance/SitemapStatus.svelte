<script lang="ts">
	import { Button, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { showDate } from '../../core/admin-dates.js';
	import { SITEMAP_PATH } from '../../core/paths.js';
	import { getSitemapStatus, submitSitemap } from '../../remote/admin-search-performance.remote.js';
	import { getAccess } from '../access.js';

	/** Whether Google knows the sitemap. */
	const status = getSitemapStatus();
	const access = getAccess();

	const form = submitSitemap.enhance(async (form) => {
		if (!(await form.submit().updates()) || !submitSitemap.result) return;
		const { problem } = submitSitemap.result;
		if (problem) toast.error(m.the_sitemap_was_not_submitted(), { description: problem });
		else toast.success(m.sitemap_submitted_to_google());
	});

	const text = $derived.by(() => {
		if (status.error) return m.google_couldnt_be_asked();
		if (!status.current) return m.asking_google();
		const { data, problem } = status.current;
		if (problem !== undefined) return problem;
		if (!data) return m.google_was_never_told_about_it();
		const { readAt, submittedAt, errors, warnings } = data;
		if (!readAt)
			return submittedAt
				? m.submitted_on_not_read({ date: showDate(submittedAt) })
				: m.submitted_not_read();
		return m.read_by_google_on_with_errors_and({ date: showDate(readAt), errors, warnings });
	});
</script>

<section class="flex flex-wrap items-center justify-between gap-4 rounded-panel border p-4">
	<div class="grid gap-1">
		<h2 class="text-subhead font-medium">{m.sitemap()}</h2>
		<p class="text-subhead text-muted-foreground">{SITEMAP_PATH}: {text}</p>
	</div>
	{#if access.can('seo-settings.edit')}
		<form {...form}>
			<Button.Root type="submit" variant="outline" loading={!!submitSitemap.pending}>
				{status.current?.data ? m.submit_again() : m.submit_to_google()}
			</Button.Root>
		</form>
	{/if}
</section>
