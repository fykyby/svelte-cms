<script lang="ts">
	import { Badge, Button, Card, ItemList, Link, Skeleton } from '@fykyby/svelte-ui';
	import { showNumber } from '../../core/admin-numbers.js';
	import { m } from '../../paraglide/messages.js';
	import { SEO_PATH } from '../../core/paths.js';
	import { SEO_PROBLEMS, writeSeoQuery, type SeoProblemKind } from '../../core/seo.js';
	import { checkSeo } from '../../remote/admin-seo.remote.js';
	import FadeWhileLoading from '../search-performance/FadeWhileLoading.svelte';

	/** The check has the rest. */
	const MAX_KINDS = 5;
	// Not awaited, as it looks at the whole site.
	const check = checkSeo({ page: 1 });
	const report = $derived(check.current);
	const problems = $derived(
		report &&
			(Object.keys(SEO_PROBLEMS) as SeoProblemKind[])
				.map((kind) => ({ kind, count: report.counts[kind] }))
				.filter(({ count }) => count > 0)
	);
</script>

<Card.Root>
	<Card.Header>
		<Card.Title level={2}>{m.seo_check()}</Card.Title>
		<Card.Description>
			{m.what_could_be_better_in_everything_that()}
			{#if report?.progress}{m.open_the_check_to_read_the_texts()}{/if}
		</Card.Description>
		<Card.Action>
			<Button.Root href={SEO_PATH} variant="outline" size="sm">{m.open_check()}</Button.Root>
		</Card.Action>
	</Card.Header>
	<Card.Content>
		{#if check.error}
			<p role="alert" class="text-destructive-text">{m.the_site_couldnt_be_checked()}</p>
		{:else}
			<FadeWhileLoading value={problems}>
				{#snippet placeholder()}<Skeleton.Root class="h-20 w-full" />{/snippet}
				{#snippet children(problems: { kind: SeoProblemKind; count: number }[])}
					{#if problems.length}
						<ItemList.Root>
							{#each problems.slice(0, MAX_KINDS) as { kind, count } (kind)}
								<ItemList.Item>
									<ItemList.Content>
										<ItemList.Title href={SEO_PATH + writeSeoQuery({ page: 1, problem: kind })}>
											{SEO_PROBLEMS[kind]()}
										</ItemList.Title>
									</ItemList.Content>
									<ItemList.Actions>
										<Badge.Root
											variant={kind === 'hidden' ? 'secondary' : 'warning'}
											class="tabular-nums"
										>
											{showNumber(count)}
										</Badge.Root>
									</ItemList.Actions>
								</ItemList.Item>
							{/each}
						</ItemList.Root>
						{#if problems.length > MAX_KINDS}
							<p class="mt-4">
								<Link.Root href={SEO_PATH}>
									{m.more_of_them({ count: problems.length - MAX_KINDS })}
								</Link.Root>
							</p>
						{/if}
					{:else}
						<p class="text-muted-foreground">
							{report?.progress ? m.no_problems_found_so_far() : m.no_problems_found()}
						</p>
					{/if}
				{/snippet}
			</FadeWhileLoading>
		{/if}
	</Card.Content>
</Card.Root>
