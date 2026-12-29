<script lang="ts">
	import { Badge } from '@fykyby/svelte-ui';

	interface Props {
		label: string;
		/** Where it comes from, such as `Post`. */
		tag?: string;
	}

	/** Tells a field of an item apart from the fields of the block that shows it. */
	let { label, tag }: Props = $props();
</script>

<span class="flex min-w-0 items-center gap-2">
	{#if tag}<Badge.Root variant="secondary">{tag}</Badge.Root>{/if}
	<span class="min-w-0 truncate">{label}</span>
</span>
