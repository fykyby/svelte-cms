<script lang="ts">
	import { Card } from '@fykyby/svelte-ui';
	import type { Snippet } from 'svelte';
	import LanguageSwitch from './LanguageSwitch.svelte';

	interface Props {
		title: string;
		description: string;
		children: Snippet;
	}

	let { title, description, children }: Props = $props();
</script>

<svelte:head>
	<title>{title} - CMS</title>
</svelte:head>

<main class="grid min-h-dvh place-items-center p-6">
	<div class="grid w-full max-w-sm gap-4">
		<Card.Root>
			<Card.Header>
				<Card.Title level={1}>{title}</Card.Title>
				<Card.Description>{description}</Card.Description>
			</Card.Header>
			<Card.Content>
				{@render children()}
			</Card.Content>
		</Card.Root>
		<LanguageSwitch />
	</div>
</main>
