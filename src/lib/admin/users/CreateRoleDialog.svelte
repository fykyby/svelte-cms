<script lang="ts">
	import { Button, Dialog } from '@fykyby/svelte-ui';
	import { goto } from '$app/navigation';
	import { m } from '../../paraglide/messages.js';
	import { rolePath } from '../../core/paths.js';
	import { createRoleSchema, type Role } from '../../core/roles.js';
	import { createRole } from '../../remote/admin-roles.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	interface Props {
		/** The role to copy. Left out for one that can't do anything yet. */
		source?: Role;
		onclose: () => void;
	}

	let { source, onclose }: Props = $props();

	let open = $state(true);
	/** The id of the new role. */
	let created: string | undefined;

	const uid = $props.id();
	const create = createRole.for(uid);

	const form = create.preflight(createRoleSchema).enhance(async (form) => {
		if (!(await form.submit()) || !create.result) return;
		created = create.result.id;
		open = false;
	});

	function finish() {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		if (created) void goto(rolePath(created));
		else onclose();
	}
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && finish()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>
				{source ? m.duplicate_named({ name: source.name }) : m.create_role_title()}
			</Dialog.Title>
			<Dialog.Description>
				{source ? m.the_new_role_starts_with_the_same() : m.you_choose_what_it_can_do_in()}
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={create.fields.issues()} />
			{#if source}<input {...create.fields.copyOf.as('hidden', source.id)} />{/if}
			<FormField
				label={m.name()}
				autocomplete="off"
				{...create.fields.name.as('text')}
				issues={create.fields.name.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!create.pending}>
					{source ? m.duplicate_role() : m.create_role()}
				</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
