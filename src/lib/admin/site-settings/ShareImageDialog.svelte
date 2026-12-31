<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { saveSiteImageSchema } from '../../core/site-settings.js';
	import { saveShareImage } from '../../remote/admin-site-settings.remote.js';
	import MediaControl from '../editor/MediaControl.svelte';
	import FormAlerts from '../FormAlerts.svelte';

	interface Props {
		/** The id of the image that is used now. */
		current: string | null;
		onclose: () => void;
	}

	let { current, onclose }: Props = $props();

	let open = $state(true);
	let image = $state(untrack(() => current ?? ''));

	const uid = $props.id();
	const save = saveShareImage.for(uid);

	const form = save.preflight(saveSiteImageSchema).enhance(async (form) => {
		if (!(await form.submit()) || !save.result) return;
		toast.success('Sharing image changed');
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>Change sharing image</Dialog.Title>
			<Dialog.Description>
				Apps like WhatsApp, Slack and Facebook show it next to links to the site, for pages and
				items without an image of their own. 1200 × 630 pixels works best: other shapes are cut off.
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid grid-cols-1 gap-6" novalidate>
			<FormAlerts issues={save.fields.allIssues()} />
			<input type="hidden" name={save.fields.image.as('text').name} value={image} />
			<MediaControl kind="image" label="Image" bind:value={image} />
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!save.pending}>Save</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
