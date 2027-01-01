<script lang="ts">
	import { Button, Heading, Text } from '@fykyby/svelte-ui';
	import { describeError } from '../core/errors.js';

	/** For when no page was chosen, or it can't be shown. Needs nothing from the server. */
	let { status }: { status: number } = $props();

	const { title, text } = $derived(describeError(status));
</script>

<svelte:head>
	<title>{title}</title>
</svelte:head>

<main class="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
	<Heading.Root level={1} class="max-w-(--reading-width)">{title}</Heading.Root>
	<Text.Root size="lead" muted class="max-w-(--reading-width)">{text}</Text.Root>
	<Button.Root href="/">Go to the home page</Button.Root>
</main>
