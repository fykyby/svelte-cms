<script lang="ts">
	import { Field, Input } from '@fykyby/svelte-ui';
	import type { ComponentProps } from 'svelte';

	type Props = ComponentProps<typeof Input.Root> & {
		label: string;
		description?: string;
		issues?: { message: string }[];
	};

	let { label, description, issues = [], ...input }: Props = $props();
</script>

<Field.Root>
	<Field.Label>{label}</Field.Label>
	<Input.Root {...input} />
	{#if description}
		<Field.Description>{description}</Field.Description>
	{/if}
	<Field.Error errors={issues.map(({ message }) => message)} />
</Field.Root>
