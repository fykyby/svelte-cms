<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';

	/** What to show instead of a form whose link no longer works. `href` leads to a new one. */
	let { href }: { href: string } = $props();
</script>

<div class="grid gap-6">
	<p>This link has expired or was already used.</p>
	<Button.Root {href}>Get a new link</Button.Root>
</div>
