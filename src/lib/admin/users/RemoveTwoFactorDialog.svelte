<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { listUsers, listVisitors, removeTwoFactor } from '../../remote/admin-users.remote.js';
	import FormAlerts from '../FormAlerts.svelte';

	interface Props {
		/** A user or a visitor. */
		account: { id: string; name?: string; email: string };
		/** The list that shows the account. */
		list: typeof listUsers | typeof listVisitors;
		onclose: () => void;
	}

	let { account, list, onclose }: Props = $props();

	let open = $state(true);

	const uid = $props.id();
	const remove = removeTwoFactor.for(uid);

	const form = remove.enhance(async (form) => {
		if (!(await form.submit().updates(list)) || !remove.result) return;
		toast.success('Two-factor authentication turned off');
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Turn off two-factor authentication for {account.name}?</AlertDialog.Title>
			<AlertDialog.Description>
				{account.email} can then log in with only their password, such as after they lost their phone.
				Make sure that it was really them who asked. They can turn it on again.
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form} class="grid gap-6">
			<FormAlerts issues={remove.fields.issues()} />
			<input {...remove.fields.id.as('hidden', account.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!remove.pending}>Cancel</AlertDialog.Cancel>
				<Button.Root type="submit" variant="destructive" loading={!!remove.pending}>
					Turn off
				</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
