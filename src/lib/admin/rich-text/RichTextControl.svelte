<script lang="ts">
	import { Field, Skeleton } from '@fykyby/svelte-ui';
	import type { StoredRichText } from '../../core/rich-text.js';

	interface Props {
		label: string;
		/** Whether it can have images. */
		images: boolean;
		value: StoredRichText;
		issues?: string[];
	}

	let { label, images, value = $bindable(), issues }: Props = $props();
</script>

<!-- Not a `Field`: it would give its id to every input in it, such as the captions of images. -->
<div role="group" aria-label={label} class="grid grid-cols-1 gap-2">
	<span class="text-subhead font-medium">{label}</span>
	<!-- Tiptap is large, so it only loads for the blocks that need it. -->
	<svelte:boundary>
		{const { default: RichTextEditor } = $derived(await import('./RichTextEditor.svelte'))}
		<RichTextEditor {label} {images} bind:value invalid={!!issues?.length} />
		{#snippet pending()}<Skeleton.Root class="h-60 rounded-field" />{/snippet}
		{#snippet failed()}
			<p role="alert" class="text-subhead text-destructive-text">
				The editor could not be loaded. Save your changes, then reload the page.
			</p>
		{/snippet}
	</svelte:boundary>
	<Field.Error errors={issues} />
</div>
