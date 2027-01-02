<script lang="ts">
	import { Badge } from '@fykyby/svelte-ui';
	import { m } from '../paraglide/messages.js';
	import type { LayoutStatus } from '../core/layout-draft.js';

	/** `unsaved` is for the editors, where there can be changes that aren't in the draft yet. */
	let { status }: { status: LayoutStatus | 'unsaved' } = $props();

	const statuses = {
		empty: { label: m.empty(), variant: 'secondary' },
		draft: { label: m.draft(), variant: 'secondary' },
		changed: { label: m.unpublished_changes(), variant: 'warning' },
		published: { label: m.published(), variant: 'success' },
		unsaved: { label: m.unsaved_changes(), variant: 'warning' }
	} as const satisfies Record<LayoutStatus | 'unsaved', unknown>;

	const { label, variant } = $derived(statuses[status]);
</script>

<Badge.Root {variant}>{label}</Badge.Root>
