<script lang="ts">
	import { Alert } from '@fykyby/svelte-ui';

	/** What is wrong with a form as a whole, rather than with one of its fields. */
	let { issues = [] }: { issues?: { message: string }[] } = $props();
</script>

{#each issues as { message } (message)}
	<Alert.Root variant="destructive" role="alert">
		<Alert.Title>{message}</Alert.Title>
	</Alert.Root>
{/each}
