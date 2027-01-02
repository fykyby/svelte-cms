<script lang="ts">
	import { Field, Select } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { ADMIN_ROLE } from '../../core/users.js';
	import { listRoles } from '../../remote/admin-roles.remote.js';

	interface Props {
		/** What the form calls the field. */
		name: string;
		/** The id of a role. Empty until one is chosen. */
		value: string;
		issues?: { message: string }[];
	}

	let { name, value = $bindable(), issues = [] }: Props = $props();

	const roles = $derived([...(await listRoles()), { id: ADMIN_ROLE, name: m.admin_role() }]);
</script>

<Field.Root>
	<Field.Label>{m.role()}</Field.Label>
	<Select.Root type="single" {name} bind:value>
		<Select.Trigger class="w-full">
			{roles.find(({ id }) => id === value)?.name ?? m.choose_a_role()}
		</Select.Trigger>
		<Select.Content>
			{#each roles as { id, name } (id)}
				<Select.Item value={id} label={name}>{name}</Select.Item>
			{/each}
		</Select.Content>
	</Select.Root>
	<Field.Description>
		{#if value === ADMIN_ROLE}
			{m.can_do_everything_and_manage_users_and()}
		{:else}
			{m.the_roles_section_says_what_each_can()}
		{/if}
	</Field.Description>
	<Field.Error errors={issues.map(({ message }) => message)} />
</Field.Root>
