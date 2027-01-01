<script lang="ts">
	/** Whether an account logs in with a code from an app, for the column of a table. */
	let { on }: { on: boolean } = $props();
</script>

{#if on}On{:else}<span class="text-muted-foreground">Off</span>{/if}
