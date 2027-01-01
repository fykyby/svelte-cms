<script lang="ts">
	import { Button, Dialog } from '@fykyby/svelte-ui';
	import { passwordSchema } from '../../core/credentials.js';
	import { createBackupCodes } from '../../remote/auth.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';
	import BackupCodes from './BackupCodes.svelte';

	let { onclose }: { onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const create = createBackupCodes.for(uid);
	const { _password } = create.fields;

	const form = create.preflight(passwordSchema).enhance(async (form) => {
		// It changes nothing that a query shows.
		await form.submit().updates();
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		{#if create.result}
			<BackupCodes
				title="New Backup Codes"
				codes={create.result.backupCodes}
				ondone={() => (open = false)}
			/>
		{:else}
			<Dialog.Header>
				<Dialog.Title>Make New Backup Codes</Dialog.Title>
				<Dialog.Description>The old ones stop working.</Dialog.Description>
			</Dialog.Header>
			<form {...form} class="grid gap-6" novalidate>
				<FormAlerts issues={create.fields.issues()} />
				<FormField
					label="Current password"
					autocomplete="current-password"
					{..._password.as('password')}
					issues={_password.issues()}
				/>
				<Dialog.Footer>
					<Button.Root type="submit" loading={!!create.pending}>Make new codes</Button.Root>
				</Dialog.Footer>
			</form>
		{/if}
	</Dialog.Content>
</Dialog.Root>
