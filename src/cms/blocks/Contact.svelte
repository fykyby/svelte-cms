<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import type { BlockProps } from '#lib/index.ts';
	import { contactSchema } from '../actions/contact-schema.ts';
	import { sendMessage } from '../actions/contact.remote.ts';
	import FormErrors from '../components/FormErrors.svelte';
	import FormField from '../components/FormField.svelte';
	import FormSection from '../components/FormSection.svelte';
	import { sectionProps } from '../section.ts';
	import type { contact } from './contact.ts';

	let { title, description, thanks, settings }: BlockProps<typeof contact> = $props();

	const { name, email, message, attachment } = sendMessage.fields;
</script>

<FormSection {title} {description} {...sectionProps(settings)}>
	{#if sendMessage.result?.sent}
		<p role="status">{thanks}</p>
	{:else}
		<form
			{...sendMessage.preflight(contactSchema)}
			enctype="multipart/form-data"
			class="grid gap-6"
			novalidate
		>
			<FormErrors issues={sendMessage.fields.issues()} />
			<FormField label="Name" autocomplete="name" {...name.as('text')} issues={name.issues()} />
			<FormField
				label="Email"
				autocomplete="email"
				{...email.as('email')}
				issues={email.issues()}
			/>
			<FormField label="Message" multiline {...message.as('text')} issues={message.issues()} />
			<FormField
				label="Attachment"
				description="Optional. A PDF or an image, of up to 5 MB."
				accept=".pdf,.jpg,.jpeg,.png"
				{...attachment.as('file')}
				issues={attachment.issues()}
			/>
			<Button.Root type="submit" class="justify-self-start" loading={!!sendMessage.pending}>
				Send message
			</Button.Root>
		</form>
	{/if}
</FormSection>
