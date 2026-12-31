<script lang="ts">
	import { Button, Dialog } from '@fykyby/svelte-ui';
	import { isLink, readLinkTarget } from '../../core/links.js';
	import FormField from '../FormField.svelte';
	import LinkControl from '../links/LinkControl.svelte';

	interface Props {
		/** Where the link leads now, as it is saved. Empty for a new one. */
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
	let link = $state(href);
	let text = $state('');
	type InputEvent = Event & { currentTarget: HTMLInputElement };
	let problems = $state.raw<{ link?: string; text?: string }>({});

	function save(event: SubmitEvent) {
		event.preventDefault();
		const next = link.trim();
		// An address can stand for itself, but not the id of a page.
		const shown = text.trim() || (readLinkTarget(next) ? '' : next);
		problems = {
			link: !next
				? 'Choose a page or enter an address'
				: isLink(next)
					? undefined
					: readLinkTarget(next)
						? 'Start the end of the address with # or ?, without spaces'
						: 'Start with /, #, https://, mailto: or tel:',
			text: withText && next && !shown ? 'Enter a text' : undefined
		};
		if (problems.link || problems.text) return;
		open = false;
		onsave({ href: next, text: shown });
	}

	function remove() {
		open = false;
		onremove();
	}
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{href ? 'Edit Link' : 'Add Link'}</Dialog.Title>
			<Dialog.Description>
				Choose a page of the site, or enter an address such as https://example.com.
			</Dialog.Description>
		</Dialog.Header>
		<form onsubmit={save} class="grid grid-cols-1 gap-6" novalidate>
			{#if withText}<FormField
					label="Text"
					value={text}
					oninput={(event: InputEvent) => (text = event.currentTarget.value)}
					issues={problems.text ? [{ message: problems.text }] : []}
				/>{/if}
			<LinkControl
				label="Leads to"
				bind:value={link}
				issues={problems.link ? [problems.link] : undefined}
				onchoose={(title: string) => (text ||= title)}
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
