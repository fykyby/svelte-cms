<script lang="ts">
	import { Field, Select } from '@fykyby/svelte-ui';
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

	const roles = $derived([...(await listRoles()), { id: ADMIN_ROLE, name: 'Admin' }]);
</script>

<Field.Root>
	<Field.Label>Role</Field.Label>
	<Select.Root type="single" {name} bind:value>
		<Select.Trigger class="w-full">
			{roles.find(({ id }) => id === value)?.name ?? 'Choose a role'}
		</Select.Trigger>
		<Select.Content>
			{#each roles as { id, name } (id)}
				<Select.Item value={id} label={name}>{name}</Select.Item>
			{/each}
		</Select.Content>
	</Select.Root>
	<Field.Description>
		{#if value === ADMIN_ROLE}
			Can do everything, and manage users and roles.
		{:else}
			The Roles section says what each can do.
		{/if}
	</Field.Description>
	<Field.Error errors={issues.map(({ message }) => message)} />
</Field.Root>
