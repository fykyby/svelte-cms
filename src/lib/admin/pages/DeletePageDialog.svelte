<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import { describeUsage } from '../../core/usage.js';
	import type { PageSummary } from '../../core/page-settings.js';
	import { deletePage, getPageUsage, listPages } from '../../remote/admin-pages.remote.js';
	import { getAccess } from '../access.js';
	import FormAlerts from '../FormAlerts.svelte';
	import GoneDialog from '../redirects/GoneDialog.svelte';

	interface Props {
		page: PageSummary;
		/** Says if the page was deleted. */
		onclose: (deleted: boolean) => void;
	}

	let { page, onclose }: Props = $props();

	const access = getAccess();
	let open = $state(true);
	/** The path that leads nowhere now, to offer a redirect. */
	let gone = $state.raw<string>();
	/** The offer comes after this dialog has faded out. */
	let offering = $state(false);

	const places = $derived(describeUsage(await getPageUsage([page.id])));
	let deleted = false;

	const remove = deletePage.for(untrack(() => page.id));

	const form = remove.enhance(async (form) => {
		if (!(await form.submit().updates(listPages)) || !remove.result) return;
		toast.success(m.page_deleted());
		deleted = true;
		gone = remove.result.gone;
		open = false;
	});

	function finish() {
		if (gone && access.can('redirects.edit')) offering = true;
		else onclose(deleted);
	}
</script>

{#if offering && gone}
	<GoneDialog from={gone} type="permanent" onclose={() => onclose(deleted)} />
{:else}
	<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && finish()}>
		<AlertDialog.Content>
			<AlertDialog.Header>
				<AlertDialog.Title>{m.delete_named({ path: page.path })}</AlertDialog.Title>
				<AlertDialog.Description>
					{m.the_page_and_its_content_are_removed()}
					{#if page.collection}
						{m.the_items_of_its_collection_stay_but()}
					{/if}
					{#if places}
						{m.the_links_to_it_in_will_stop({ places })}
					{/if}
				</AlertDialog.Description>
			</AlertDialog.Header>
			<form {...form} class="grid gap-6">
				<FormAlerts issues={remove.fields.allIssues()} />
				<input {...remove.fields.id.as('hidden', page.id)} />
				<AlertDialog.Footer>
					<AlertDialog.Cancel disabled={!!remove.pending}>{m.cancel()}</AlertDialog.Cancel>
					<Button.Root type="submit" variant="destructive" loading={!!remove.pending}>
						{m.delete_page()}
					</Button.Root>
				</AlertDialog.Footer>
			</form>
		</AlertDialog.Content>
	</AlertDialog.Root>
{/if}
