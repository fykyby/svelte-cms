<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { tick } from 'svelte';
	import type { PageSummary } from '../../core/page-settings.js';
	import { savePageChoiceSchema } from '../../core/site-settings.js';
	import { saveErrorPage, saveNotFoundPage } from '../../remote/admin-site-settings.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import PageChooser from '../links/PageChooser.svelte';

	interface Props {
		/** What it is for: addresses that lead nowhere, or all other errors. */
		kind: 'not-found' | 'error';
		/** The id of the page that is used now. */
		current: string | undefined;
		onclose: () => void;
	}

	let { kind, current, onclose }: Props = $props();

	let open = $state(true);
	let chosen = $state('');
	let element: HTMLFormElement;

	const uid = $props.id();
	// The dialog is opened for one of them, and never changes to the other.
	// svelte-ignore state_referenced_locally
	const texts =
		kind === 'not-found'
			? {
					title: 'Choose the Not Found Page',
					description:
						'Visitors get it for every address that leads nowhere, as soon as you choose it.',
					saved: 'Not found page changed'
				}
			: {
					title: 'Choose the Error Page',
					description:
						'Visitors get it when something goes wrong, such as an error in the code. It works as soon as you choose it.',
					saved: 'Error page changed'
				};
	// svelte-ignore state_referenced_locally
	const save = (kind === 'not-found' ? saveNotFoundPage : saveErrorPage).for(uid);

	const form = save.preflight(savePageChoiceSchema).enhance(async (form) => {
		if (!(await form.submit()) || !save.result) return;
		toast.success(texts.saved);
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
			<Dialog.Title>{texts.title}</Dialog.Title>
			<Dialog.Description>{texts.description}</Dialog.Description>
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
