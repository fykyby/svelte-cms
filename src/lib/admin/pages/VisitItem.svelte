<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import { DropdownMenu } from '@fykyby/svelte-ui';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';

	/** A menu item that opens the live page in a new tab. */
	let { path }: { path: string } = $props();
</script>

<DropdownMenu.Item>
	{#snippet child({ props })}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route -->
		<a {...props} href={path} target="_blank"><ExternalLinkIcon /> {m.visit_page()}</a>
	{/snippet}
</DropdownMenu.Item>
