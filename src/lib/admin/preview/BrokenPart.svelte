<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import { Alert } from '@fykyby/svelte-ui';

	/** Takes the place of a block or layout that can't be shown, often because its draft isn't finished. */
	let { label }: { label: string } = $props();
</script>

<!-- Not a text of the page, so the checks leave it out. -->
<div data-cms-ignore class="mx-auto w-full max-w-(--reading-width) p-6">
	<Alert.Root variant="destructive">
		<Alert.Title>{m.cant_be_shown({ label })}</Alert.Title>
		<Alert.Description>
			{m.its_draft_may_not_be_finished_fill()}
		</Alert.Description>
	</Alert.Root>
</div>
