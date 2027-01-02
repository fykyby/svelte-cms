<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import type { CmsConfig } from '../../core/config.js';
	import { editPageSchema, type PageSummary } from '../../core/page-settings.js';
	import { editPage, listPages } from '../../remote/admin-pages.remote.js';
	import { redirectMovedPage } from '../../remote/admin-redirects.remote.js';
	import { getAccess } from '../access.js';
	import DialogScroll from '../DialogScroll.svelte';
	import RedirectOffer from '../redirects/RedirectOffer.svelte';
	import FormAlerts from '../FormAlerts.svelte';
	import SavedDates from '../SavedDates.svelte';
	import PageFields from './PageFields.svelte';

	interface Props {
		config: CmsConfig;
		page: PageSummary;
		onclose: () => void;
	}

	let { config, page, onclose }: Props = $props();

	const access = getAccess();
	let open = $state(true);

	const uid = $props.id();
	const redirect = redirectMovedPage.for(uid);
	const edit = editPage.for(untrack(() => page.id));

	/** Set once the path has changed, to offer a redirect. */
	let moved = $state.raw<{ from: string; to: string }>();
	/** The offer comes after the settings have faded out. */
	let offering = $state(false);

	const form = edit.preflight(editPageSchema).enhance(async (form) => {
		// Saving also updates `page`.
		const { path: from, status } = page;
		if (!(await form.submit().updates(listPages)) || !edit.result) return;
		toast.success(m.settings_saved());

		// Visitors only know the paths of live pages.
		const to = edit.result.path;
		if (status !== 'draft' && to !== from) moved = { from, to };
		open = false;
	});

	function finish() {
		if (moved && access.can('redirects.edit')) offering = true;
		else onclose();
	}
</script>

{#if offering && moved}
	<RedirectOffer {redirect} id={page.id} {...moved} {onclose} />
{:else}
	<Dialog.Root bind:open onOpenChangeComplete={() => !open && finish()}>
		<Dialog.Content class="flex flex-col sm:max-w-3xl">
			<Dialog.Header>
				<Dialog.Title>{m.page_settings()}</Dialog.Title>
				<Dialog.Description>
					{m.apart_from_the_path_changes_go_live()}
				</Dialog.Description>
			</Dialog.Header>
			<form {...form} class="flex flex-col gap-(--card-padding) cms-tall:min-h-0" novalidate>
				<input {...edit.fields.id.as('hidden', page.id)} />
				<FormAlerts issues={edit.fields.issues()} />
				<DialogScroll>
					<PageFields collection={page.collection} fields={edit.fields} {config} {page} />
					<section class="grid grid-cols-1 gap-4 border-t pt-6">
						<h3 class="text-headline">{m.dates()}</h3>
						<SavedDates
							createdAt={page.createdAt}
							updatedAt={page.updatedAt}
							liveUpdatedAt={page.liveUpdatedAt}
						/>
					</section>
				</DialogScroll>
				<Dialog.Footer>
					<Button.Root type="submit" loading={!!edit.pending}>{m.save()}</Button.Root>
				</Dialog.Footer>
			</form>
		</Dialog.Content>
	</Dialog.Root>
{/if}
