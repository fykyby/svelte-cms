<script lang="ts">
	import { Button, Dialog } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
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
				? m.choose_a_page_or_enter_an_address()
				: isLink(next)
					? undefined
					: readLinkTarget(next)
						? m.start_the_end_of_the_address_with()
						: m.start_with_https_mailto_or_tel(),
			text: withText && next && !shown ? m.enter_a_text() : undefined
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
			<Dialog.Title>{href ? m.edit_link_title() : m.add_link_title()}</Dialog.Title>
			<Dialog.Description>
				{m.choose_a_page_of_the_site_or()}
			</Dialog.Description>
		</Dialog.Header>
		<form onsubmit={save} class="grid grid-cols-1 gap-6" novalidate>
			{#if withText}<FormField
					label={m.text_of_link()}
					value={text}
					oninput={(event: InputEvent) => (text = event.currentTarget.value)}
					issues={problems.text ? [{ message: problems.text }] : []}
				/>{/if}
			<LinkControl
				label={m.leads_to()}
				bind:value={link}
				issues={problems.link ? [problems.link] : undefined}
				onchoose={(title: string) => (text ||= title)}
			/>
			<Dialog.Footer>
				{#if href}
					<Button.Root variant="outline" onclick={remove}>{m.remove_link()}</Button.Root>
				{/if}
				<Button.Root type="submit">{href ? m.save_link() : m.add_link()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
