<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import { updateUserSchema, type UserSummary } from '../../core/users.js';
	import { listUsers, updateUser } from '../../remote/admin-users.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';
	import RoleField from './RoleField.svelte';

	let { user, onclose }: { user: UserSummary; onclose: () => void } = $props();

	let open = $state(true);
	let role = $state(untrack(() => user.role));

	const uid = $props.id();
	const update = updateUser.for(uid);

	const form = update.preflight(updateUserSchema).enhance(async (form) => {
		if (!(await form.submit().updates(listUsers)) || !update.result) return;
		toast.success(m.user_saved());
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{m.edit_user()}</Dialog.Title>
			<Dialog.Description>
				{m.changes_to_work_at_once({ name: user.name ?? '' })}
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={update.fields.issues()} />
			<input {...update.fields.id.as('hidden', user.id)} />
			<FormField
				label={m.your_name()}
				autocomplete="off"
				{...update.fields.name.as('text', user.name ?? '')}
				issues={update.fields.name.issues()}
			/>
			<FormField
				label={m.email()}
				description={m.they_log_in_with_it_and_can()}
				autocomplete="off"
				{...update.fields.email.as('email', user.email)}
				issues={update.fields.email.issues()}
			/>
			<RoleField
				name={update.fields.role.as('text').name}
				bind:value={role}
				issues={update.fields.role.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!update.pending}>{m.save()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
