<script lang="ts">
	import { m } from '../paraglide/messages.js';
	import { Button, ItemList } from '@fykyby/svelte-ui';

	interface Props {
		title: string;
		/** What it is now. */
		value: string;
		/** Names it in the button, such as `not found page`. */
		name: string;
		disabled?: boolean;
		/** Opens the dialog that changes it. */
		onchange: () => void;
	}

	/** One of a list of settings. */
	let { title, value, name, disabled = false, onchange }: Props = $props();
</script>

<ItemList.Item>
	<ItemList.Content class="min-w-0">
		<ItemList.Title>{title}</ItemList.Title>
		<ItemList.Description class="break-words">{value}</ItemList.Description>
	</ItemList.Content>
	<ItemList.Actions>
		<Button.Root variant="outline" aria-label={m.edit_name({ name })} {disabled} onclick={onchange}>
			{m.edit()}
		</Button.Root>
	</ItemList.Actions>
</ItemList.Item>
