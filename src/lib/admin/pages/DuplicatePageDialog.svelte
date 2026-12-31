<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { goto } from '$app/navigation';
	import type { CmsConfig } from '../../core/config.js';
	import type { PageListQuery } from '../../core/page-lists.js';
	import { duplicatePageSchema, type PageSummary } from '../../core/page-settings.js';
	import { editorPath } from '../../core/paths.js';
	import { duplicatePage } from '../../remote/admin-pages.remote.js';
	import DialogScroll from '../DialogScroll.svelte';
	import FormAlerts from '../FormAlerts.svelte';
	import PageFields from './PageFields.svelte';

	interface Props {
		config: CmsConfig;
		/** The one to copy. */
		page: PageSummary;
		/** What the list shows, for the way back. */
		list: PageListQuery;
		onclose: () => void;
	}

	let { config, page, list, onclose }: Props = $props();

	let open = $state(true);
	/** The id of the new page. */
	let created: string | undefined;

	const uid = $props.id();
	const duplicate = duplicatePage.for(uid);

	const form = duplicate.preflight(duplicatePageSchema).enhance(async (form) => {
		if (!(await form.submit().updates()) || !duplicate.result) return;
		toast.success('Page duplicated');
		created = duplicate.result.id;
		open = false;
	});

	function finish() {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		if (created) void goto(editorPath(created, list));
		else onclose();
	}
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && finish()}>
	<Dialog.Content class="flex flex-col sm:max-w-3xl">
		<Dialog.Header>
			<Dialog.Title>Duplicate {page.path}</Dialog.Title>
			<Dialog.Description>
				The new page gets a copy of the saved draft. Visitors can't see it until you publish it.
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="flex flex-col gap-(--card-padding) cms-tall:min-h-0" novalidate>
			<input {...duplicate.fields.id.as('hidden', page.id)} />
			<FormAlerts issues={duplicate.fields.issues()} />
			<DialogScroll>
				<PageFields
					collection={null}
					fields={duplicate.fields}
					{config}
					page={{ ...page, path: page.path === '/' ? '/home-copy' : `${page.path}-copy` }}
					isNew
				/>
			</DialogScroll>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!duplicate.pending}>Duplicate page</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
