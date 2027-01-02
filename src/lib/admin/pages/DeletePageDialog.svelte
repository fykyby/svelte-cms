<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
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
		toast.success('Page deleted');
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
				<AlertDialog.Title>Delete {page.path}?</AlertDialog.Title>
				<AlertDialog.Description>
					The page and its content are removed. You can't undo this.
					{#if page.collection}
						The items of its collection stay, but visitors can no longer open them.
					{/if}
					{#if places}
						The links to it in {places} will stop working at once.
					{/if}
				</AlertDialog.Description>
			</AlertDialog.Header>
			<form {...form} class="grid gap-6">
				<FormAlerts issues={remove.fields.allIssues()} />
				<input {...remove.fields.id.as('hidden', page.id)} />
				<AlertDialog.Footer>
					<AlertDialog.Cancel disabled={!!remove.pending}>Cancel</AlertDialog.Cancel>
					<Button.Root type="submit" variant="destructive" loading={!!remove.pending}>
						Delete page
					</Button.Root>
				</AlertDialog.Footer>
			</form>
		</AlertDialog.Content>
	</AlertDialog.Root>
{/if}
