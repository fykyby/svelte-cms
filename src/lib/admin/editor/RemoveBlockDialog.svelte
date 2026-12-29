<script lang="ts">
	import { AlertDialog, Button } from '@fykyby/svelte-ui';

	interface Props {
		label: string;
		onconfirm: () => void;
		onclose: () => void;
	}

	let { label, onconfirm, onclose }: Props = $props();
</script>

<AlertDialog.Root open onOpenChange={(open) => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Remove “{label}”?</AlertDialog.Title>
			<AlertDialog.Description>
				The block and its content are removed from the page once you save.
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
			<Button.Root variant="destructive" onclick={onconfirm}>Remove block</Button.Root>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
