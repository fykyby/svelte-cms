<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { tick } from 'svelte';
	import type { PageSummary } from '../../core/page-settings.js';
	import { saveNotFoundPageSchema } from '../../core/site-settings.js';
	import { saveNotFoundPage } from '../../remote/admin-site-settings.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import PageChooser from '../links/PageChooser.svelte';

	interface Props {
		/** The id of the page that is used now. */
		current: string | undefined;
		onclose: () => void;
	}

	let { current, onclose }: Props = $props();

	let open = $state(true);
	let chosen = $state('');
	let element: HTMLFormElement;

	const uid = $props.id();
	const save = saveNotFoundPage.for(uid);

	const form = save.preflight(saveNotFoundPageSchema).enhance(async (form) => {
		if (!(await form.submit()) || !save.result) return;
		toast.success('Not found page changed');
		open = false;
	});

	async function choose(id: string) {
		if (save.pending) return;
		chosen = id;
		// The form sends what is in the input.
		await tick();
		element.requestSubmit();
	}
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>Choose the not found page</Dialog.Title>
			<Dialog.Description>
				Visitors get it for every address that leads nowhere, as soon as you choose it.
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} bind:this={element} hidden>
			<input type="hidden" name={save.fields.page.as('text').name} value={chosen} />
		</form>
		<FormAlerts issues={save.fields.allIssues()} />
		<PageChooser
			singleOnly
			isChosen={({ id }: PageSummary) => id === current}
			onchoose={({ id }: PageSummary) => choose(id)}
		/>
		{#if current}
			<Dialog.Footer>
				<Button.Root variant="outline" loading={!!save.pending} onclick={() => choose('')}>
					Use none
				</Button.Root>
			</Dialog.Footer>
		{/if}
	</Dialog.Content>
</Dialog.Root>
