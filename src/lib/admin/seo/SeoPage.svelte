<script lang="ts">
	import { Button, EmptyState, Link, Spinner, Table } from '@fykyby/svelte-ui';
	import SearchCheckIcon from '@lucide/svelte/icons/search-check';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { writeListQuery } from '../../core/pagination.js';
	import {
		editorPath,
		itemEditorPath,
		layoutEditorPath,
		previewPath,
		REDIRECTS_PATH,
		SEO_PATH,
		sharedBlockPath,
		TEXT_CHECK_HASH
	} from '../../core/paths.js';
	import {
		isOpenedProblem,
		MAX_OPENED_PAGES,
		readSeoQuery,
		SEO_PROBLEMS,
		writeSeoQuery,
		type SeoProblemKind,
		type SeoResult
	} from '../../core/seo.js';
	import { findLanguage } from '../../core/text/language.js';
	import { checkSeo, getLaunchChecks } from '../../remote/admin-seo.remote.js';
	import AltsDialog from '../media/AltsDialog.svelte';
	import HeadsDialog from '../pages/HeadsDialog.svelte';
	import { getConfig } from '../config-context.js';
	import AdminPage from '../AdminPage.svelte';
	import FilterMenu from '../FilterMenu.svelte';
	import ListPagination from '../ListPagination.svelte';
	import LaunchDialog from './LaunchDialog.svelte';
	import TablePanel from '../table/TablePanel.svelte';
	import Toolbar from '../Toolbar.svelte';

	const config = getConfig();
	/** The problems of texts, which need rules for the language of the site. */
	const isTextProblem = (kind: SeoProblemKind) => kind === 'readability' || kind === 'phrases';
	const canCheckTexts = $derived(!!findLanguage(config.locale));

	const query = $derived(readSeoQuery(page.url));
	/** For links, which must not lead to the last filter while the results of the next one load. */
	const latest = $derived(readSeoQuery($state.eager(page.url)));
	const report = $derived(await checkSeo(query));
	const checks = $derived(await getLaunchChecks());
	const todo = $derived(checks.filter(({ done }) => !done).length);
	let showsChecks = $state(false);
	/** Those whose titles and descriptions editors type. Those of items come from their fields. */
	const pageIds = $derived(
		query.problem === 'title' || query.problem === 'description'
			? report.items.filter(({ type }) => type === 'page').map(({ id }) => id)
			: []
	);
	/** The pages when the dialog was opened, as they leave the list once they are saved. */
	let editedPages = $state.raw<string[]>();
	let addingAlts = $state(false);
	const isWaiting = $derived(latest.problem !== query.problem);
	const waitsFor = $derived(
		!isWaiting
			? ''
			: isOpenedProblem(latest.problem)
				? 'Opening every page…'
				: latest.problem === 'overlap'
					? 'Asking Google…'
					: ''
	);
	const options = $derived(
		(Object.keys(SEO_PROBLEMS) as SeoProblemKind[])
			.filter((kind) => canCheckTexts || !isTextProblem(kind))
			.map((value) => ({
				value,
				label:
					report.counts[value] === undefined
						? SEO_PROBLEMS[value]
						: `${SEO_PROBLEMS[value]} (${report.counts[value]})`
			}))
	);

	function filter(problem?: SeoProblemKind) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		void goto(SEO_PATH + writeSeoQuery({ page: 1, problem }), { reset: false });
	}

	function getEditor({ type, id, label, collection = '' }: SeoResult): string {
		if (type === 'redirect') return REDIRECTS_PATH + writeListQuery({ search: label, page: 1 });
		if (type === 'layout') return layoutEditorPath(id);
		if (type === 'shared-block') return sharedBlockPath(id);
		if (type === 'item') return itemEditorPath(collection, id);
		return editorPath(id, { search: '', page: 1 });
	}
</script>

{#snippet filters()}
	<FilterMenu label="Problem" value={query.problem} {options} onchange={filter} />
	{#if query.problem}
		<Button.Root variant="ghost" size="sm" onclick={() => filter()}>Clear filters</Button.Root>
	{/if}
	<span role="status" class="flex items-center gap-2 text-subhead text-muted-foreground">
		{#if waitsFor}<Spinner.Root label="" /> {waitsFor}{/if}
	</span>
{/snippet}

<AdminPage title="SEO check" fill>
	<p class="max-w-prose text-subhead text-muted-foreground">
		What could be better for search engines, in everything that is live. Drafts and links in the
		site's code aren't checked. {canCheckTexts ? 'Headings, texts and phrases' : 'Headings'} are only
		checked when you choose them as the problem, as every page has to be opened for that.
	</p>
	<Toolbar actions={filters}>
		{#if pageIds.length}
			<Button.Root size="sm" onclick={() => (editedPages = pageIds)}>Edit titles</Button.Root>
		{:else if query.problem === 'alt' && report.total}
			<Button.Root size="sm" onclick={() => (addingAlts = true)}>Add alt texts</Button.Root>
		{/if}
		<Button.Root variant="outline" size="sm" onclick={() => (showsChecks = true)}>
			Launch checklist{todo ? ` (${todo} to do)` : ''}
		</Button.Root>
	</Toolbar>
	{#if report.unopened}
		<p class="text-subhead text-warning-text">
			{report.unopened}
			{report.unopened === 1 ? "page wasn't" : "pages weren't"} checked. At most {MAX_OPENED_PAGES} pages
			are opened, and none during maintenance.
		</p>
	{/if}

	{#if report.googleProblem}
		<p class="text-subhead text-warning-text">
			Only the phrases that editors chose were compared, as Google gave no numbers. {report.googleProblem}
		</p>
	{/if}

	{#if report.total}
		<TablePanel>
			<Table.Header>
				<Table.Row>
					<Table.Head>Where</Table.Head>
					<Table.Head class="max-sm:hidden">Problems</Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each report.items as result (`${result.type}:${result.id}`)}
					{#snippet problems()}
						<ul class="grid gap-1">
							{#each result.problems as { kind, text } (text)}
								<li class={['break-words', kind === 'hidden' && 'text-muted-foreground']}>
									{text}
								</li>
							{/each}
						</ul>
						{#if result.problems.some(({ kind }) => isTextProblem(kind))}
							<!-- Only what has a page has these, and goes by its path. -->
							<Link.Root
								href={previewPath(result.label) + TEXT_CHECK_HASH}
								target="_blank"
								class="mt-2 inline-block"
							>
								Show in the preview
							</Link.Root>
						{/if}
					{/snippet}
					<Table.Row>
						<!-- `max-w-0` lets a long path or title be cut off instead of widening the table. -->
						<Table.Cell class="w-full max-w-0 align-top sm:w-2/5">
							<Link.Root
								href={getEditor(result)}
								variant="subtle"
								class="block truncate font-medium"
							>
								{result.label}
							</Link.Root>
							<div class="truncate text-footnote text-muted-foreground" title={result.title}>
								{result.title}
							</div>
							<!-- Small screens have no room for the other column. -->
							<div class="mt-2 whitespace-normal sm:hidden">{@render problems()}</div>
						</Table.Cell>
						<Table.Cell class="w-3/5 max-w-0 align-top whitespace-normal max-sm:hidden">
							{@render problems()}
						</Table.Cell>
					</Table.Row>
				{/each}
			</Table.Body>
		</TablePanel>
		<ListPagination
			list={report}
			write={(number: number) => writeSeoQuery({ ...latest, page: number })}
		/>
	{:else if query.problem}
		<p class="text-center text-subhead text-muted-foreground">Nothing has this problem.</p>
	{:else}
		<EmptyState.Root>
			<EmptyState.Icon><SearchCheckIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={2}>No problems found</EmptyState.Title>
				<EmptyState.Description>
					Titles, descriptions, links and alt texts look good.
				</EmptyState.Description>
			</EmptyState.Header>
		</EmptyState.Root>
	{/if}
</AdminPage>

{#if editedPages}
	<HeadsDialog ids={editedPages} list={checkSeo} onclose={() => (editedPages = undefined)} />
{/if}
{#if addingAlts}
	<AltsDialog usedOnly updates={[checkSeo]} onclose={() => (addingAlts = false)} />
{/if}
{#if showsChecks}<LaunchDialog {checks} onclose={() => (showsChecks = false)} />{/if}
