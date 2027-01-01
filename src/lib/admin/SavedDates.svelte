<script lang="ts">
	import { DescriptionList } from '@fykyby/svelte-ui';
	import type { Snippet } from 'svelte';
	import { showMoment } from '../core/admin-dates.js';

	interface Props {
		createdAt: Date;
		/** When anything was last saved, drafts included. */
		updatedAt: Date;
		/** When what visitors see last changed, if it is live. */
		liveUpdatedAt?: Date | null;
		/** More items for the list. */
		children?: Snippet;
	}

	/** When a page or an item was created and updated. */
	let { createdAt, updatedAt, liveUpdatedAt, children }: Props = $props();
</script>

<DescriptionList.Root variant="grid">
	<DescriptionList.Item term="Created">{showMoment(createdAt)}</DescriptionList.Item>
	<DescriptionList.Item term="Updated">{showMoment(updatedAt)}</DescriptionList.Item>
	{#if liveUpdatedAt}
		<DescriptionList.Item term="Live version updated">
			{showMoment(liveUpdatedAt)}
		</DescriptionList.Item>
	{/if}
	{@render children?.()}
</DescriptionList.Root>
