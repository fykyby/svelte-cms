<script lang="ts">
	import { Cta } from '@fykyby/svelte-ui';
	import type { BlockProps } from '#lib/index.ts';
	import ActionButtons from '../components/ActionButtons.svelte';
	import type { cta } from './cta.ts';

	let { title, description, style, buttons }: BlockProps<typeof cta> = $props();
</script>

{#snippet actions()}
	<ActionButtons {buttons} />
{/snippet}

<Cta.Root
	card={style === 'card'}
	{title}
	description={description || undefined}
	actions={buttons.length ? actions : undefined}
/>
