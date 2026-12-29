<script lang="ts">
	import { Button, Dialog } from '@fykyby/svelte-ui';
	import { isSafeLink } from '../../core/guards.js';
	import FormField from '../FormField.svelte';

	interface Props {
		/** Where the link leads now. Empty for a new one. */
		href: string;
		/** Whether to ask for the text, too, as none is selected. */
		withText: boolean;
		onsave: (link: { href: string; text: string }) => void;
		onremove: () => void;
		onclose: () => void;
	}

	let { href, withText, onsave, onremove, onclose }: Props = $props();

	let open = $state(true);
	// svelte-ignore state_referenced_locally
	let address = $state(href);
	let text = $state('');
	type InputEvent = Event & { currentTarget: HTMLInputElement };
	let problem = $state<string>();

	function save(event: SubmitEvent) {
		event.preventDefault();
		const next = address.trim();
		if (!isSafeLink(next)) {
			problem = 'Start with /, #, https://, mailto: or tel:';
			return;
		}
		open = false;
		onsave({ href: next, text: text.trim() || next });
	}

	function remove() {
		open = false;
		onremove();
	}
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{href ? 'Edit link' : 'Add link'}</Dialog.Title>
			<Dialog.Description>
				A path such as /about, or a full address such as https://example.com.
			</Dialog.Description>
		</Dialog.Header>
		<form onsubmit={save} class="grid gap-6" novalidate>
			{#if withText}<FormField
					label="Text"
					value={text}
					oninput={(event: InputEvent) => (text = event.currentTarget.value)}
				/>{/if}
			<FormField
				label="Address"
				value={address}
				oninput={(event: InputEvent) => (address = event.currentTarget.value)}
				issues={problem ? [{ message: problem }] : []}
			/>
			<Dialog.Footer>
				{#if href}
					<Button.Root variant="outline" onclick={remove}>Remove link</Button.Root>
				{/if}
				<Button.Root type="submit">{href ? 'Save link' : 'Add link'}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
