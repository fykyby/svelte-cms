<script lang="ts">
	import { Field, Input, Textarea } from '@fykyby/svelte-ui';
	import type { ComponentProps } from 'svelte';

	type Props = ComponentProps<typeof Input.Root> & {
		label: string;
		description?: string;
		issues?: { message: string }[];
		/** For more than one line. */
		multiline?: boolean;
	};

	/** A field of a remote form, like `<FormField label="Email" {...email.as('email')} issues={email.issues()} />`. */
	let { label, description, issues = [], multiline = false, ...input }: Props = $props();
</script>

<Field.Root>
	<Field.Label>{label}</Field.Label>
	{#if multiline}
		<Textarea.Root {...input as ComponentProps<typeof Textarea.Root>} rows={6} />
	{:else}
		<Input.Root {...input} />
	{/if}
	{#if description}
		<Field.Description>{description}</Field.Description>
	{/if}
	<!-- One is enough: an empty email isn't a valid one either. -->
	<Field.Error errors={issues.slice(0, 1).map(({ message }) => message)} />
</Field.Root>
