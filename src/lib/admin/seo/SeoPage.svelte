<script lang="ts">
	import { Button, EmptyState, Link, Spinner, Table, ToggleGroup } from '@fykyby/svelte-ui';
	import SearchCheckIcon from '@lucide/svelte/icons/search-check';
	import { onDestroy, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { writeListQuery } from '../../core/pagination.js';
	import {
		editorPath,
		itemEditorPath,
		layoutEditorPath,
		REDIRECTS_PATH,
		SEO_HASH,
		SEO_PATH,
		sharedBlockPath
	} from '../../core/paths.js';
	import {
		MAX_OPENED_PAGES,
		readSeoQuery,
		SEO_PROBLEMS,
		writeSeoQuery,
		type SeoProblemKind,
		type SeoResult
	} from '../../core/seo.js';
	import { findLanguage } from '../../core/text/language.js';
	import { checkMoreSeo, checkSeo } from '../../remote/admin-seo.remote.js';
	import AltsDialog from '../media/AltsDialog.svelte';
	import HeadsDialog from '../pages/HeadsDialog.svelte';
	import { getConfig } from '../config-context.js';
	import AdminPage from '../AdminPage.svelte';
	import FilterMenu from '../FilterMenu.svelte';
	import ListPagination from '../ListPagination.svelte';
	import TablePanel from '../table/TablePanel.svelte';
	import Toolbar from '../Toolbar.svelte';

	const config = getConfig();
	/** The problems of texts, which need rules for the language of the site. */
	const isTextProblem = (kind: SeoProblemKind) => kind === 'readability' || kind === 'phrases';
	const canCheckTexts = $derived(!!findLanguage(config.locale));
	/** Only those whose text is checked have these. */
	const isInText = (kind: SeoProblemKind) => kind === 'headings' || isTextProblem(kind);

	const query = $derived(readSeoQuery(page.url));
	/** For links, which must not lead to the last filter while the results of the next one load. */
	const latest = $derived(readSeoQuery($state.eager(page.url)));
	const report = $derived(await checkSeo(query));
	/** Those whose titles and descriptions editors type. Those of items come from their fields. */
	const pageIds = $derived(
		!query.problem || query.problem === 'title' || query.problem === 'description'
			? report.items
					.filter(
						({ type, problems }) =>
							type === 'page' &&
							problems.some(({ kind }) => kind === 'title' || kind === 'description')
					)
					.map(({ id }) => id)
			: []
	);
	const lacksAlts = $derived((!query.problem || query.problem === 'alt') && report.counts.alt > 0);
	/** The pages when the dialog was opened, as they leave the list once they are saved. */
	let editedPages = $state.raw<string[]>();
	let addingAlts = $state(false);

	let checking = $state(false);
	/** Whether the rest couldn't be checked. */
	let failed = $state(false);

	// The pages take long to open, so what is known already shows first, and the rest joins it. This
	// starts again when something was changed from here, or the other version is shown.
	$effect(() => {
		if (report.progress && !failed && !checking) untrack(() => void checkRest());
	});

	async function checkRest() {
		if (checking) return;
		checking = true;
		try {
			let last = '';
			while (!closed) {
				await checkMoreSeo({ drafts: query.drafts });
				if (closed) return;
				await checkSeo(query).refresh();
				const { progress } = await checkSeo(query);
				if (!progress) return;
				// It would never end if nothing came of it.
				const state = JSON.stringify([query.drafts, progress]);
				if (state === last) throw new Error('No progress');
				last = state;
			}
		} catch {
			failed = true;
		} finally {
			checking = false;
		}
	}

	/** Nobody needs the rest once this page is left. */
	let closed = false;
	onDestroy(() => (closed = true));

	const options = $derived(
		(Object.keys(SEO_PROBLEMS) as SeoProblemKind[])
			.filter((kind) => canCheckTexts || !isTextProblem(kind))
			.map((value) => ({
				value,
				label: `${SEO_PROBLEMS[value]} (${report.counts[value]})`
			}))
	);

	function filter(problem?: SeoProblemKind) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		void goto(SEO_PATH + writeSeoQuery({ ...latest, page: 1, problem }), { reset: false });
	}

	function show(drafts: boolean) {
		failed = false;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		void goto(SEO_PATH + writeSeoQuery({ ...latest, page: 1, drafts }), { reset: false });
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
	<ToggleGroup.Root
		type="single"
		required
		aria-label="Version"
		bind:value={() => (latest.drafts ? 'drafts' : 'live'), (version) => show(version === 'drafts')}
	>
		<ToggleGroup.Item value="live">Live</ToggleGroup.Item>
		<ToggleGroup.Item value="drafts">Drafts</ToggleGroup.Item>
	</ToggleGroup.Root>
	<FilterMenu label="Problem" value={query.problem} {options} onchange={filter} />
	{#if query.problem}
		<Button.Root variant="ghost" size="sm" onclick={() => filter()}>Clear filters</Button.Root>
	{/if}
	{#if failed}
		<span role="alert" class="flex items-center gap-3 text-subhead text-destructive-text">
			Not everything could be checked.
			<Button.Root variant="outline" size="sm" onclick={() => (failed = false)}>
				Try again
			</Button.Root>
		</span>
	{:else if report.progress}
		{const { opened, pages } = $derived(report.progress)}
		<span class="flex items-center gap-2 text-subhead text-muted-foreground tabular-nums">
			<Spinner.Root label="" />
			{opened < pages ? `Reading the pages: ${opened} of ${pages}` : 'Asking Google…'}
		</span>
	{/if}
{/snippet}

<AdminPage title="SEO Check" fill>
	<p class="max-w-prose text-subhead text-muted-foreground">
		What could be better for search engines,
		{query.drafts ? 'if every saved draft were published.' : 'in everything that is live.'}
		Headings and texts are read from the pages themselves, so they join the list after a moment. Links
		in the site's code aren't checked.
	</p>
	<Toolbar actions={filters}>
		<div class="flex flex-wrap gap-3">
			{#if pageIds.length}
				<Button.Root variant="outline" onclick={() => (editedPages = pageIds)}>
					Edit titles and descriptions
				</Button.Root>
			{/if}
			{#if lacksAlts}
				<Button.Root variant="outline" onclick={() => (addingAlts = true)}>
					Add alt texts
				</Button.Root>
			{/if}
		</div>
	</Toolbar>
	{#if report.unopened}
		<p class="text-subhead text-warning-text">
			{report.unopened}
			{report.unopened === 1 ? "page wasn't" : "pages weren't"} read, so their headings and texts aren't
			checked. At most {MAX_OPENED_PAGES} pages are read, and none during maintenance.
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
						{#if result.hasChanges}
							<p class="mt-2 text-footnote text-muted-foreground">
								{query.drafts
									? 'Visitors only see this version once it is published.'
									: 'Has unpublished changes, which are checked in the drafts.'}
							</p>
						{/if}
						{#if result.problems.some(({ kind }) => isInText(kind))}
							<Link.Root href={getEditor(result) + SEO_HASH} class="mt-2 inline-block">
								Show in the editor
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
		<p class="text-center text-subhead text-muted-foreground">
			Nothing has this problem{report.progress ? ' so far' : ''}.
		</p>
	{:else if !report.progress}
		<EmptyState.Root>
			<EmptyState.Icon><SearchCheckIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={2}>No problems found</EmptyState.Title>
				<EmptyState.Description>
					Titles, descriptions, links, texts and images look good.
				</EmptyState.Description>
			</EmptyState.Header>
		</EmptyState.Root>
	{/if}
</AdminPage>

{#if editedPages}
	<HeadsDialog
		mode={query.drafts ? 'drafts' : 'live'}
		ids={editedPages}
		list={checkSeo}
		onclose={() => (editedPages = undefined)}
	/>
{/if}
{#if addingAlts}
	<AltsDialog usedOnly updates={[checkSeo]} onclose={() => (addingAlts = false)} />
{/if}
