<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { saveVerificationSchema, type SiteVerification } from '../../core/site-settings.js';
	import { saveVerification } from '../../remote/admin-site-settings.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	let { current, onclose }: { current: SiteVerification; onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const save = saveVerification.for(uid);

	const form = save.preflight(saveVerificationSchema).enhance(async (form) => {
		if (!(await form.submit()) || !save.result) return;
		toast.success(m.verification_codes_saved());
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{m.verification_codes_title()}</Dialog.Title>
			<Dialog.Description>
				{m.these_let_you_open_the_site_in()}
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={save.fields.issues()} />
			<FormField
				label={m.google_search_console()}
				{...save.fields.google.as('text', current.google)}
				issues={save.fields.google.issues()}
			/>
			<FormField
				label={m.bing_webmaster_tools()}
				{...save.fields.bing.as('text', current.bing)}
				issues={save.fields.bing.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!save.pending}>{m.save()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
