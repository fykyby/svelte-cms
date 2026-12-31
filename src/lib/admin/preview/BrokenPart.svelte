<script lang="ts">
	import { Alert } from '@fykyby/svelte-ui';

	/** Takes the place of a block or layout that can't be shown, often because its draft isn't finished. */
	let { label }: { label: string } = $props();
</script>

<!-- Not a text of the page, so the checks leave it out. -->
<div data-cms-ignore class="mx-auto w-full max-w-(--reading-width) p-6">
	<Alert.Root variant="destructive">
		<Alert.Title>“{label}” can't be shown</Alert.Title>
		<Alert.Description>
			Its draft may not be finished. Fill in what is missing, then reload this page.
		</Alert.Description>
	</Alert.Root>
</div>
