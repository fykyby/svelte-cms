<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import { Field, OtpInput } from '@fykyby/svelte-ui';

	interface Props {
		name: string;
		/** Empty it after a wrong code: typing would only replace the last digit. */
		value: string;
		description: string;
		autofocus?: boolean;
		issues?: { message: string }[];
	}

	/** The six digits that an authenticator app shows. */
	let { name, value = $bindable(), description, autofocus = false, issues = [] }: Props = $props();
</script>

<Field.Root>
	<Field.Label>{m.code()}</Field.Label>
	<!-- Apps often show it with a space, which would otherwise keep it from being pasted. -->
	<OtpInput.Root
		{name}
		bind:value
		{autofocus}
		maxlength={6}
		groups={[3, 3]}
		pasteTransformer={(text) => text.replace(/\D/g, '')}
	/>
	<Field.Description>{description}</Field.Description>
	<Field.Error errors={issues.map(({ message }) => message)} />
</Field.Root>
