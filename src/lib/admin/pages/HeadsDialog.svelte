<script lang="ts">
	import { Button, Dialog, Field, Input, Switch, Textarea, toast } from '@fykyby/svelte-ui';
	import type { RemoteQueryUpdate } from '$app/server';
	import { SvelteMap } from 'svelte/reactivity';
	import { m } from '../../paraglide/messages.js';
	import type { PageHead } from '../../core/page-settings.js';
	import { DESCRIPTION_LENGTH, TITLE_LENGTH } from '../../core/seo.js';
	import { getPageHeads, savePageHeads } from '../../remote/admin-pages.remote.js';
	import { getAccess } from '../access.js';
	import DialogScroll from '../DialogScroll.svelte';
	import FormAlerts from '../FormAlerts.svelte';

	interface Props {
		ids: string[];
		/** The query of the table that this was opened from. */
		list: RemoteQueryUpdate;
		/** What to change: also what is live, only the drafts, or what the editor chooses here. */
		mode?: 'live' | 'drafts' | 'ask';
		onclose: () => void;
	}

	/** Changes the titles and descriptions of several pages at once. */
	let { ids, list, mode = 'ask', onclose }: Props = $props();

	const access = getAccess();
	const canPublish = $derived(access.can('pages.publish'));
	let open = $state(true);
	/** The switch, if there is one. */
	let chosen = $state(false);
	const live = $derived(mode === 'live' || (mode === 'ask' && chosen));
	/** Mistakes show after the first try, not while someone is still typing. */
	let tried = $state(false);
	/** Only those that were changed, so that the others aren't saved. */
	const changes = new SvelteMap<string, Pick<PageHead, 'title' | 'description'>>();

	const pages = $derived(await getPageHeads(ids));
	const isLive = $derived(pages.some(({ status }) => status !== 'draft'));

	const uid = $props.id();
	const save = savePageHeads.for(uid);

	const form = save.enhance(async (form) => {
		tried = true;
		if ([...changes.values()].some(({ title }) => !title.trim())) {
			toast.error(m.every_page_needs_a_title());
			return;
		}
		const count = changes.size;
		if (!(await form.submit().updates(list)) || !save.result) return;
		const { failed } = save.result;
		if (failed.length) {
			toast.error(m.of_couldnt_be_saved({ count: failed.length, count2: count }), {
				description: failed[0]?.message
			});
		} else {
			toast.success(
				m.pages_saved({ count }),
				live ? undefined : { description: m.visitors_see_it_once_they_are_published() }
			);
		}
		open = false;
	});

	function change(page: PageHead, values: Partial<PageHead>) {
		const { title, description } = { ...page, ...changes.get(page.id), ...values };
		if (title === page.title && description === page.description) changes.delete(page.id);
		else changes.set(page.id, { title, description });
	}

	/** Sends what the draft already has, as only that isn't live yet. */
	function putLive({ id, title, description }: PageHead) {
		changes.set(id, { title, description });
		chosen = true;
	}
</script>

{#snippet length(count: number, limit: number)}
	<Field.Description class={count > limit ? 'text-warning-text' : undefined}>
		{m.of_about_characters({ count, limit })}
	</Field.Description>
{/snippet}

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex max-h-[calc(100svh-2rem)] flex-col sm:max-w-2xl">
		<Dialog.Header>
			<Dialog.Title>{m.titles_and_descriptions()}</Dialog.Title>
			<Dialog.Description>
				{m.for_browsers_and_search_engines_layouts_can()}
				{#if mode === 'live'}
					{m.visitors_see_them_at_once_other_unpublished()}
				{:else if mode === 'drafts'}
					{m.only_the_drafts_change_until_they_are()}
				{/if}
			</Dialog.Description>
		</Dialog.Header>
		<DialogScroll flush class="min-h-40 flex-1 divide-y overflow-y-auto">
			{#each pages as page (page.id)}
				{const values = $derived(changes.get(page.id) ?? page)}
				<fieldset class="grid grid-cols-1 gap-4 px-(--card-padding) py-6">
					<legend class="contents">
						<span class="font-medium break-words">{page.path}</span>
					</legend>
					{#if page.waits && mode !== 'drafts'}
						<div class="flex flex-wrap items-center justify-between gap-3">
							{#if live && changes.has(page.id)}
								<p class="text-subhead text-muted-foreground">{m.goes_live_once_you_save()}</p>
							{:else}
								<p class="text-subhead text-warning-text">
									{m.saved_but_not_published_visitors_still_get()}
								</p>
								{#if canPublish}
									<Button.Root variant="outline" size="sm" onclick={() => putLive(page)}>
										{m.put_live()}
									</Button.Root>
								{/if}
							{/if}
						</div>
					{/if}
					<Field.Root>
						<Field.Label>{m.title()}</Field.Label>
						<Input.Root
							bind:value={
								() => values.title, (title) => change(page, { title: String(title ?? '') })
							}
						/>
						{@render length(values.title.trim().length, TITLE_LENGTH)}
						<Field.Error errors={tried && !values.title.trim() ? [m.enter_a_title()] : undefined} />
					</Field.Root>
					<Field.Root>
						<Field.Label>{m.description()}</Field.Label>
						<Textarea.Root
							maxlength={500}
							bind:value={
								() => values.description,
								(description) => change(page, { description: String(description ?? '') })
							}
						/>
						{@render length(values.description.trim().length, DESCRIPTION_LENGTH)}
					</Field.Root>
				</fieldset>
			{/each}
		</DialogScroll>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={save.fields.allIssues()} />
			<input
				{...save.fields.changes.as(
					'hidden',
					JSON.stringify([...changes].map(([id, values]) => ({ id, ...values })))
				)}
			/>
			{#if mode === 'live'}
				<input type="hidden" name={save.fields.live.as('checkbox').name} value="on" />
			{:else if mode === 'ask' && isLive && canPublish}
				<Field.Root>
					<div class="flex items-center gap-3">
						<Switch.Root name={save.fields.live.as('checkbox').name} bind:checked={chosen} />
						<Field.Label>{m.also_change_what_visitors_see_now()}</Field.Label>
					</div>
					<Field.Description>
						{m.other_unpublished_changes_stay_in_the_drafts()}
					</Field.Description>
				</Field.Root>
			{/if}
			<Dialog.Footer>
				<p class="mr-auto self-center text-subhead text-muted-foreground" role="status">
					{m.changed_label({ size: changes.size })}
				</p>
				<Button.Root type="submit" disabled={!changes.size} loading={!!save.pending}>
					{m.save()}
				</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
