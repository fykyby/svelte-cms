<script lang="ts">
	import { Badge } from '@fykyby/svelte-ui';
	import type { PageStatus } from '../../core/page-settings.js';

	/** `unsaved` is for the editor, where there can be changes that aren't in the draft yet. */
	let { status }: { status: PageStatus | 'unsaved' } = $props();

	const statuses = {
		draft: { label: 'Draft', variant: 'secondary' },
		changed: { label: 'Unpublished changes', variant: 'warning' },
		published: { label: 'Published', variant: 'success' },
		unsaved: { label: 'Unsaved changes', variant: 'warning' }
	} as const satisfies Record<PageStatus | 'unsaved', unknown>;

	const { label, variant } = $derived(statuses[status]);
</script>

<Badge.Root {variant}>{label}</Badge.Root>
