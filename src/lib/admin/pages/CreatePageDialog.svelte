<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { goto } from '$app/navigation';
	import type { CmsConfig } from '../../core/config.js';
	import { pageSettingsSchema } from '../../core/page-settings.js';
	import { editorPath } from '../../core/paths.js';
	import { createPage } from '../../remote/admin-pages.remote.js';
	import PageFields from './PageFields.svelte';

	interface Props {
		config: CmsConfig;
		/** Which page of the list is open. */
		listPage: number;
		onclose: () => void;
	}

	let { config, listPage, onclose }: Props = $props();

	// Each time the dialog opens, it gets a form without old values or errors.
	const uid = $props.id();
	const create = createPage.for(uid);

	const form = create.preflight(pageSettingsSchema).enhance(async (form) => {
		if (!(await form.submit()) || !create.result) return;
		toast.success('Page created');
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		await goto(editorPath(create.result.id, listPage));
	});
</script>

<Dialog.Root open onOpenChange={(open) => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>New page</Dialog.Title>
			<Dialog.Description>Visitors can't see it until you publish it.</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<PageFields fields={create.fields} {config} />
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!create.pending}>Create page</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
