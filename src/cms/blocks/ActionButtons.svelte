<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';

	let { buttons }: { buttons: { label: string; href: string }[] } = $props();
</script>

{#each buttons as { label, href }, index (index)}
	<Button.Root size="lg" variant={index === 0 ? 'default' : 'outline'} {href}>{label}</Button.Root>
{/each}
