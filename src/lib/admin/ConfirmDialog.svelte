<script lang="ts">
	import { m } from '../paraglide/messages.js';
	import { AlertDialog, Button } from '@fykyby/svelte-ui';

	interface Props {
		title: string;
		description: string;
		/** What the button says. */
		action: string;
		destructive?: boolean;
		onconfirm: () => void;
		/** Called once it has faded out, confirmed or not. */
		onclose: () => void;
	}

	/** Asks before something that happens in the browser only. */
	let { title, description, action, destructive = false, onconfirm, onclose }: Props = $props();

	let open = $state(true);

	function confirm() {
		// It can still be clicked while it fades out.
		if (!open) return;
		open = false;
		onconfirm();
	}
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{title}</AlertDialog.Title>
			<AlertDialog.Description>{description}</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{m.cancel()}</AlertDialog.Cancel>
			<Button.Root variant={destructive ? 'destructive' : 'default'} onclick={confirm}>
				{action}
			</Button.Root>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
