<script lang="ts">
	import { Field, Label, RadioGroup } from '@fykyby/svelte-ui';
	import { USER_ROLES, type UserRole } from '../../core/users.js';
	import { roles } from './roles.js';

	interface Props {
		/** What the form calls the field. */
		name: string;
		value: UserRole;
		issues?: { message: string }[];
	}

	let { name, value = $bindable(), issues = [] }: Props = $props();

	const uid = $props.id();
</script>

<Field.Root>
	<Field.Label>Role</Field.Label>
	<RadioGroup.Root {name} bind:value>
		{#each USER_ROLES as role (role)}
			<div class="flex items-center gap-2">
				<RadioGroup.Item value={role} id="{uid}-{role}" />
				<Label.Root for="{uid}-{role}">{roles[role].label}</Label.Root>
			</div>
		{/each}
	</RadioGroup.Root>
	<Field.Description>{roles[value].description}</Field.Description>
	<Field.Error errors={issues.map(({ message }) => message)} />
</Field.Root>
