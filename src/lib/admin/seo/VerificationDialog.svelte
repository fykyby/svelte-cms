<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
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
		toast.success('Verification codes saved');
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>Verification Codes</Dialog.Title>
			<Dialog.Description>
				These let you open the site in these tools with your own account. Choose the HTML tag as the
				way to verify it, and paste the tag or only its code here. The search performance in the CMS
				doesn't need them.
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={save.fields.issues()} />
			<FormField
				label="Google Search Console"
				{...save.fields.google.as('text', current.google)}
				issues={save.fields.google.issues()}
			/>
			<FormField
				label="Bing Webmaster Tools"
				{...save.fields.bing.as('text', current.bing)}
				issues={save.fields.bing.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!save.pending}>Save</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
