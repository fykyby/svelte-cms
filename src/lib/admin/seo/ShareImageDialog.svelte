<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { m } from '../../paraglide/messages.js';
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
		toast.success(m.sharing_image_changed());
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{m.edit_sharing_image()}</Dialog.Title>
			<Dialog.Description>
				{m.apps_like_whatsapp_slack_and_facebook_show()}
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid grid-cols-1 gap-6" novalidate>
			<FormAlerts issues={save.fields.allIssues()} />
			<input type="hidden" name={save.fields.image.as('text').name} value={image} />
			<MediaControl kind="image" label={m.image()} bind:value={image} />
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!save.pending}>{m.save()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
