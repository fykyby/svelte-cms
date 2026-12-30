<script lang="ts">
	let { name }: { name: string } = $props();

	/** Editors may type it like in a link, or with spaces. */
	const id = $derived(name.trim().replace(/^#/, '').replace(/\s+/g, '-'));
</script>

<!-- Where links like `/about#team` lead, right above a section. Stays clear of the sticky header. -->
{#if id}<div {id} class="scroll-mt-14"></div>{/if}
