<script lang="ts">
	import { Button, Dialog, Field, Input, Switch, Textarea, toast } from '@fykyby/svelte-ui';
	import type { RemoteQueryUpdate } from '$app/server';
	import { SvelteMap } from 'svelte/reactivity';
	import type { PageHead } from '../../core/page-settings.js';
	import { DESCRIPTION_LENGTH, TITLE_LENGTH } from '../../core/seo.js';
	import { getPageHeads, savePageHeads } from '../../remote/admin-pages.remote.js';
	import DialogScroll from '../DialogScroll.svelte';
	import FormAlerts from '../FormAlerts.svelte';

	interface Props {
		ids: string[];
		/** The query of the table that this was opened from. */
		list: RemoteQueryUpdate;
		onclose: () => void;
	}

	/** Changes the titles and descriptions of several pages at once. */
	let { ids, list, onclose }: Props = $props();

	let open = $state(true);
	let live = $state(false);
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
			toast.error('Every page needs a title');
			return;
		}
		const count = changes.size;
		if (!(await form.submit().updates(list)) || !save.result) return;
		const { failed } = save.result;
		if (failed.length) {
			toast.error(`${failed.length} of ${count} couldn't be saved`, {
				description: failed[0]?.message
			});
		} else {
			toast.success(
				`${count} ${count === 1 ? 'page' : 'pages'} saved`,
				live ? undefined : { description: 'Visitors see it once they are published.' }
			);
		}
		open = false;
	});

	function change(page: PageHead, values: Partial<PageHead>) {
		const { title, description } = { ...page, ...changes.get(page.id), ...values };
		if (title === page.title && description === page.description) changes.delete(page.id);
		else changes.set(page.id, { title, description });
	}
</script>

{#snippet length(count: number, limit: number)}
	<Field.Description class={count > limit ? 'text-warning-text' : undefined}>
		{count} of about {limit} characters
	</Field.Description>
{/snippet}

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex max-h-[calc(100svh-2rem)] flex-col sm:max-w-2xl">
		<Dialog.Header>
			<Dialog.Title>Titles and Descriptions</Dialog.Title>
			<Dialog.Description>
				For browsers and search engines. Layouts can add something to the title, such as the name of
				the site.
			</Dialog.Description>
		</Dialog.Header>
		<DialogScroll flush class="min-h-40 flex-1 divide-y overflow-y-auto">
			{#each pages as page (page.id)}
				{const values = $derived(changes.get(page.id) ?? page)}
				<fieldset class="grid grid-cols-1 gap-4 px-(--card-padding) py-6">
					<legend class="contents">
						<span class="font-medium break-words">{page.path}</span>
					</legend>
					<Field.Root>
						<Field.Label>Title</Field.Label>
						<Input.Root
							bind:value={
								() => values.title, (title) => change(page, { title: String(title ?? '') })
							}
						/>
						{@render length(values.title.trim().length, TITLE_LENGTH)}
						<Field.Error errors={tried && !values.title.trim() ? ['Enter a title'] : undefined} />
					</Field.Root>
					<Field.Root>
						<Field.Label>Description</Field.Label>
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
			{#if isLive}
				<Field.Root>
					<div class="flex items-center gap-3">
						<Switch.Root name={save.fields.live.as('checkbox').name} bind:checked={live} />
						<Field.Label>Also change what visitors see now</Field.Label>
					</div>
					<Field.Description>
						Other unpublished changes stay in the drafts. If this is off, publish the pages later.
					</Field.Description>
				</Field.Root>
			{/if}
			<Dialog.Footer>
				<p class="mr-auto self-center text-subhead text-muted-foreground" role="status">
					{changes.size} changed
				</p>
				<Button.Root type="submit" disabled={!changes.size} loading={!!save.pending}>
					Save
				</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
