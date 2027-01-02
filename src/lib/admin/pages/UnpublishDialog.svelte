<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import type { PageSummary } from '../../core/page-settings.js';
	import { listPages, unpublishPage } from '../../remote/admin-pages.remote.js';
	import { getAccess } from '../access.js';
	import GoneDialog from '../redirects/GoneDialog.svelte';

	let { page, onclose }: { page: PageSummary; onclose: () => void } = $props();

	const access = getAccess();
	let open = $state(true);
	/** The path that leads nowhere now, to offer a redirect. */
	let gone = $state.raw<string>();
	/** The offer comes after this dialog has faded out. */
	let offering = $state(false);

	const unpublish = unpublishPage.for(untrack(() => page.id));

	const form = unpublish.enhance(async (form) => {
		if (!(await form.submit().updates(listPages)) || !unpublish.result) return;
		toast.success(m.is_no_longer_live({ path: page.path }));
		gone = unpublish.result.gone;
		open = false;
	});

	function finish() {
		if (gone && access.can('redirects.edit')) offering = true;
		else onclose();
	}
</script>

{#if offering && gone}
	<GoneDialog from={gone} type="temporary" onclose={() => onclose()} />
{:else}
	<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && finish()}>
		<AlertDialog.Content>
			<AlertDialog.Header>
				<AlertDialog.Title>{m.unpublish_named({ path: page.path })}</AlertDialog.Title>
				<AlertDialog.Description>
					{page.collection
						? m.visitors_cant_open_any_item_of_it()
						: m.visitors_cant_open_the_page()}
				</AlertDialog.Description>
			</AlertDialog.Header>
			<form {...form}>
				<input {...unpublish.fields.id.as('hidden', page.id)} />
				<AlertDialog.Footer>
					<AlertDialog.Cancel disabled={!!unpublish.pending}>{m.cancel()}</AlertDialog.Cancel>
					<Button.Root type="submit" loading={!!unpublish.pending}>
						{m.unpublish_page()}
					</Button.Root>
				</AlertDialog.Footer>
			</form>
		</AlertDialog.Content>
	</AlertDialog.Root>
{/if}
