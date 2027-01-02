<script lang="ts">
	import { Button, EmptyState, Link, Spinner, Table, ToggleGroup } from '@fykyby/svelte-ui';
	import SearchCheckIcon from '@lucide/svelte/icons/search-check';
	import { onDestroy, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { m } from '../../paraglide/messages.js';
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
	import { getAccess } from '../access.js';
	import AdminPage from '../AdminPage.svelte';
	import FilterMenu from '../FilterMenu.svelte';
	import ListPagination from '../ListPagination.svelte';
	import TablePanel from '../table/TablePanel.svelte';
	import Toolbar from '../Toolbar.svelte';

	const config = getConfig();
	const access = getAccess();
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
	/** From here, they change what the check shows, so live pages have to be published as well. */
	const canEditHeads = $derived(
		access.can('pages.edit') && (query.drafts || access.can('pages.publish'))
	);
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
				if (state === last) {
					failed = true;
					return;
				}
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
				label: `${SEO_PROBLEMS[value]()} (${report.counts[value]})`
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
		aria-label={m.version()}
		bind:value={() => (latest.drafts ? 'drafts' : 'live'), (version) => show(version === 'drafts')}
	>
		<ToggleGroup.Item value="live">{m.live_version()}</ToggleGroup.Item>
		<ToggleGroup.Item value="drafts">{m.drafts()}</ToggleGroup.Item>
	</ToggleGroup.Root>
	<FilterMenu label={m.problem()} value={query.problem} {options} onchange={filter} />
	{#if query.problem}
		<Button.Root variant="ghost" size="sm" onclick={() => filter()}>
			{m.clear_filters()}
		</Button.Root>
	{/if}
	{#if failed}
		<span role="alert" class="flex items-center gap-3 text-subhead text-destructive-text">
			{m.not_everything_could_be_checked()}
			<Button.Root variant="outline" size="sm" onclick={() => (failed = false)}>
				{m.try_again()}
			</Button.Root>
		</span>
	{:else if report.progress}
		{const { opened, pages } = $derived(report.progress)}
		<span class="flex items-center gap-2 text-subhead text-muted-foreground tabular-nums">
			<Spinner.Root label="" />
			{opened < pages ? m.reading_the_pages_of({ opened, pages }) : m.asking_google()}
		</span>
	{/if}
{/snippet}

<AdminPage title={m.seo_check()} fill>
	<Toolbar actions={filters}>
		<div class="flex flex-wrap gap-3">
			{#if pageIds.length && canEditHeads}
				<Button.Root variant="outline" onclick={() => (editedPages = pageIds)}>
					{m.edit_titles_and_descriptions()}
				</Button.Root>
			{/if}
			{#if lacksAlts && access.can('media.edit')}
				<Button.Root variant="outline" onclick={() => (addingAlts = true)}>
					{m.add_alt_texts()}
				</Button.Root>
			{/if}
		</div>
	</Toolbar>
	{#if report.unopened}
		<p class="text-subhead text-warning-text">
			{m.pages_not_read({ count: report.unopened, max: MAX_OPENED_PAGES })}
		</p>
	{/if}

	{#if report.googleProblem}
		<p class="text-subhead text-warning-text">
			{m.only_the_phrases_that_editors_chose_were({ googleProblem: report.googleProblem })}
		</p>
	{/if}

	{#if report.total}
		<TablePanel>
			<Table.Header>
				<Table.Row>
					<Table.Head>{m.where()}</Table.Head>
					<Table.Head class="max-sm:hidden">{m.problems()}</Table.Head>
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
									? m.visitors_only_see_this_version_once_it()
									: m.has_unpublished_changes_which_are_checked_in()}
							</p>
						{/if}
						{#if result.problems.some(({ kind }) => isInText(kind))}
							<Link.Root href={getEditor(result) + SEO_HASH} class="mt-2 inline-block">
								{m.show_in_the_editor()}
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
			{report.progress ? m.nothing_has_this_problem_so_far() : m.nothing_has_this_problem()}
		</p>
	{:else if !report.progress}
		<EmptyState.Root>
			<EmptyState.Icon><SearchCheckIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={2}>{m.no_problems_found_title()}</EmptyState.Title>
				<EmptyState.Description>
					{m.titles_descriptions_links_texts_and_images_look()}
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
