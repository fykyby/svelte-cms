<script lang="ts">
	import { Badge } from '@fykyby/svelte-ui';
	import type { LayoutStatus } from '../core/layout-draft.js';

	/** `unsaved` is for the editors, where there can be changes that aren't in the draft yet. */
	let { status }: { status: LayoutStatus | 'unsaved' } = $props();

	const statuses = {
		empty: { label: 'Empty', variant: 'secondary' },
		draft: { label: 'Draft', variant: 'secondary' },
		changed: { label: 'Unpublished changes', variant: 'warning' },
		published: { label: 'Published', variant: 'success' },
		unsaved: { label: 'Unsaved changes', variant: 'warning' }
	} as const satisfies Record<LayoutStatus | 'unsaved', unknown>;

	const { label, variant } = $derived(statuses[status]);
</script>

<Badge.Root {variant}>{label}</Badge.Root>
