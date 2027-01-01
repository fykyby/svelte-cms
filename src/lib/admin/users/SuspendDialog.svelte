<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import {
		listUsers,
		listVisitors,
		suspendAccount,
		unsuspendAccount
	} from '../../remote/admin-users.remote.js';
	import FormAlerts from '../FormAlerts.svelte';

	interface Props {
		/** A user or a visitor. Someone who is suspended can log in again after this. */
		account: { id: string; name?: string; email: string; suspended: boolean };
		/** The list that shows the account. */
		list: typeof listUsers | typeof listVisitors;
		onclose: () => void;
	}

	let { account, list, onclose }: Props = $props();

	let open = $state(true);

	const uid = $props.id();
	/** What it was when the dialog opened, as the list changes before the dialog is gone. */
	const { suspended, name, email, id } = untrack(() => account);
	const change = (suspended ? unsuspendAccount : suspendAccount).for(uid);

	const form = change.enhance(async (form) => {
		if (!(await form.submit().updates(list)) || !change.result) return;
		toast.success(suspended ? 'Account unsuspended' : 'Account suspended');
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{suspended ? 'Unsuspend' : 'Suspend'} {name}?</AlertDialog.Title>
			<AlertDialog.Description>
				{#if suspended}
					{email} can log in again, with the same password as before.
				{:else}
					{email} is logged out at once and can't log in until you unsuspend the account. Nothing is deleted.
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form} class="grid gap-6">
			<FormAlerts issues={change.fields.issues()} />
			<input {...change.fields.id.as('hidden', id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!change.pending}>Cancel</AlertDialog.Cancel>
				<Button.Root
					type="submit"
					variant={suspended ? 'default' : 'destructive'}
					loading={!!change.pending}
				>
					{suspended ? 'Unsuspend account' : 'Suspend account'}
				</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
