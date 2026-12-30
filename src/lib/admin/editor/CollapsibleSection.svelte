<script lang="ts">
	import { Collapsible, Field } from '@fykyby/svelte-ui';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { untrack, type Snippet } from 'svelte';
	import { FoldMotion } from './fold-motion.svelte.js';

	interface Props {
		label: string;
		/** Next to the label, such as how many items there are. */
		details?: string;
		open?: boolean;
		/** Whether something inside is wrong. It then unfolds, as mistakes must not stay hidden. */
		wrong?: boolean;
		errors?: string[];
		/** Buttons on the right. */
		actions?: Snippet;
		children: Snippet;
	}

	/** A part of a form that can be folded. */
	let {
		label,
		details,
		open = $bindable(true),
		wrong = false,
		errors,
		actions,
		children
	}: Props = $props();

	const motion = new FoldMotion(untrack(() => open));

	$effect(() => {
		if (wrong) untrack(() => (open = true));
	});
</script>

<Collapsible.Root bind:open onOpenChangeComplete={motion.complete} role="group" aria-label={label}>
	<div class="flex items-center justify-between gap-3">
		<Collapsible.Trigger
			class="group flex h-10 min-w-0 items-center gap-2 rounded-control pr-3 text-subhead font-medium focus-ring invalid-ring"
			aria-invalid={errors ? 'true' : undefined}
		>
			<ChevronRightIcon
				class="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-glass group-data-[state=open]:rotate-90"
			/>
			<span class="truncate">{label}</span>
			{#if details !== undefined}
				<span class="font-normal text-muted-foreground tabular-nums">{details}</span>
			{/if}
		</Collapsible.Trigger>
		{#if actions}<div class="flex shrink-0 items-center gap-3">{@render actions()}</div>{/if}
	</div>
	<!-- Outside the content, so that it also shows while the section is folded. -->
	<Field.Error {errors} class="pt-2" />

	<Collapsible.Content class={motion.class}>
		{@render children()}
	</Collapsible.Content>
</Collapsible.Root>
