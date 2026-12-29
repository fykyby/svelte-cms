<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { goto } from '$app/navigation';
	import type { CmsConfig } from '../../core/config.js';
	import type { ListQuery } from '../../core/pagination.js';
	import { pageSettingsSchema } from '../../core/page-settings.js';
	import { editorPath } from '../../core/paths.js';
	import { createPage } from '../../remote/admin-pages.remote.js';
	import PageFields from './PageFields.svelte';

	interface Props {
		config: CmsConfig;
		/** What the list shows, for the way back. */
		list: ListQuery;
		onclose: () => void;
	}

	let { config, list, onclose }: Props = $props();

	let open = $state(true);
	/** The id of the new page. */
	let created: string | undefined;

	// Each time the dialog opens, it gets a form without old values or errors.
	const uid = $props.id();
	const create = createPage.for(uid);

	const form = create.preflight(pageSettingsSchema).enhance(async (form) => {
		if (!(await form.submit()) || !create.result) return;
		toast.success('Page created');
		created = create.result.id;
		open = false;
	});

	function finish() {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		if (created) void goto(editorPath(created, list));
		else onclose();
	}
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && finish()}>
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
