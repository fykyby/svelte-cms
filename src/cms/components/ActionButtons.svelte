<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';

	/** Those that lead to a page that isn't live have no `href`. */
	let { buttons }: { buttons: { label: string; href: string }[] } = $props();
</script>

{#each buttons.filter(({ href }) => href) as { label, href }, index (index)}
	<Button.Root size="lg" variant={index === 0 ? 'default' : 'outline'} {href}>{label}</Button.Root>
{/each}
