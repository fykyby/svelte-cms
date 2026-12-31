<script lang="ts">
	import { Heading, Text } from '@fykyby/svelte-ui';
	import type { MaintenanceMessage } from '../core/site-settings.js';

	/** Takes the place of every page during maintenance, without a layout. */
	let { message }: { message: MaintenanceMessage } = $props();
</script>

<svelte:head>
	<title>{message.title}</title>
</svelte:head>

<main class="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
	<Heading.Root level={1} class="max-w-(--reading-width) wrap-anywhere">
		{message.title}
	</Heading.Root>
	{#if message.text}
		<Text.Root size="lead" muted class="max-w-(--reading-width) wrap-anywhere whitespace-pre-line">
			{message.text}
		</Text.Root>
	{/if}
</main>
