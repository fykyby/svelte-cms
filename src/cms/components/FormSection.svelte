<script lang="ts">
	import { Card, Section } from '@fykyby/svelte-ui';
	import type { ComponentProps, Snippet } from 'svelte';

	type Props = Omit<ComponentProps<typeof Section.Root>, 'title'> & {
		title: string;
		description?: string;
		children: Snippet;
	};

	/** A title with a form, or what comes after it, on a card below. */
	let { title, description, children, ...section }: Props = $props();
</script>

<Section.Root {...section}>
	<div class="grid grid-cols-1 gap-12">
		<Section.Header {title} description={description || undefined} centered />
		<Card.Root class="mx-auto w-full max-w-md">
			<Card.Content>{@render children()}</Card.Content>
		</Card.Root>
	</div>
</Section.Root>
