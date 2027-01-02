<script lang="ts">
	import { m } from '../../paraglide/messages.js';

	/** Whether an account logs in with a code from an app, for the column of a table. */
	let { on }: { on: boolean } = $props();
</script>

{#if on}{m.on_state()}{:else}<span class="text-muted-foreground">{m.off_state()}</span>{/if}
