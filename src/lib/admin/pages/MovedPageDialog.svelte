<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { redirectMovedPage } from '../../remote/admin-redirects.remote.js';

	interface Props {
		id: string;
		/** The path the page had. */
		from: string;
		/** The path it has now. */
		to: string;
		onclose: () => void;
	}

	let { id, from, to, onclose }: Props = $props();

	let open = $state(true);

	const uid = $props.id();
	const redirect = redirectMovedPage.for(uid);

	const form = redirect.enhance(async (form) => {
		if (await form.submit()) {
			if (!redirect.result) return;
			toast.success('Redirect created');
			open = false;
		} else toast.error(form.fields.allIssues()?.[0]?.message ?? 'The redirect was not created');
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Redirect the old path?</AlertDialog.Title>
			<AlertDialog.Description>
				The page moved from <strong class="break-words">{from}</strong> to
				<strong class="break-words">{to}</strong>. A redirect keeps old links and search results
				working.
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form}>
			<input {...redirect.fields.id.as('hidden', id)} />
			<input {...redirect.fields.from.as('hidden', from)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!redirect.pending}>No redirect</AlertDialog.Cancel>
				<Button.Root type="submit" loading={!!redirect.pending}>Create redirect</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
