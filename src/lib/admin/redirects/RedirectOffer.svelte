<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import MarkedText from '../MarkedText.svelte';
	import { m } from '../../paraglide/messages.js';
	import type { redirectMovedItem } from '../../remote/admin-collections.remote.js';
	import type { redirectMovedPage } from '../../remote/admin-redirects.remote.js';

	interface Props {
		/** Creates the redirect. */
		redirect: Omit<typeof redirectMovedPage | typeof redirectMovedItem, 'for'>;
		/** The page or item that moved. */
		id: string;
		/** The path it had. */
		from: string;
		/** The path it has now. */
		to: string;
		onclose: () => void;
	}

	let { redirect, id, from, to, onclose }: Props = $props();

	let open = $state(true);

	const form = untrack(() => redirect).enhance(async (form) => {
		if (await form.submit()) {
			if (!redirect.result) return;
			toast.success(m.redirect_created());
			open = false;
		} else toast.error(form.fields.allIssues()?.[0]?.message ?? m.the_redirect_was_not_created());
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.redirect_the_old_path()}</AlertDialog.Title>
			<AlertDialog.Description>
				<MarkedText text={m.the_page_moved({ from, to })}>
					{#snippet children(part: string)}<strong class="break-words">{part}</strong>{/snippet}
				</MarkedText>
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form}>
			<input {...redirect.fields.id.as('hidden', id)} />
			<input {...redirect.fields.from.as('hidden', from)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!redirect.pending}>{m.no_redirect()}</AlertDialog.Cancel>
				<Button.Root type="submit" loading={!!redirect.pending}>{m.create_redirect()}</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
