<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * The part of a dialog that can get long. Only this scrolls, so that the title and buttons stay in
	 * view. What is around it has to be a column that can shrink (`flex flex-col`, `cms-tall:min-h-0`).
	 */
	let { children }: { children: Snippet } = $props();
</script>

<!-- `relative` keeps hidden inputs from making the dialog longer. -->
<div
	class="relative rounded-panel border p-(--panel-padding) cms-tall:min-h-0 cms-tall:overflow-y-auto cms-tall:overscroll-contain"
>
	<div class="grid grid-cols-1 gap-6">{@render children()}</div>
</div>
