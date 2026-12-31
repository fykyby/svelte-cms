<script lang="ts">
	import { Alert, Button, toast } from '@fykyby/svelte-ui';
	import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';
	import type { DraftActivity } from '../../core/presence.js';

	interface Props {
		activity: DraftActivity | undefined;
		/** The one that the editor shows. */
		revision: number;
		/** The editor's own save must not look like someone else's. */
		saving: boolean;
		unsaved: boolean;
		/** Brings what was saved into the editor. */
		onload: () => Promise<void>;
	}

	/** Says that someone saved the draft after this editor loaded it. */
	let { activity, revision, saving, unsaved, onload }: Props = $props();

	const newer = $derived(
		!saving && activity && activity.revision > revision ? activity : undefined
	);
	let loading = $state(false);

	const describe = ({ savedBy }: DraftActivity) =>
		savedBy?.self
			? 'You saved changes in another tab'
			: `${savedBy?.name ?? 'Someone else'} saved changes`;

	async function load() {
		loading = true;
		try {
			await onload();
		} catch {
			toast.error('The changes could not be loaded');
		} finally {
			loading = false;
		}
	}
</script>

<!-- Always there, so that screen readers notice when it gets something to say. -->
<div role="status" class={newer ? 'shrink-0' : 'sr-only'}>
	{#if newer}
		<Alert.Root variant="info" role={null} class="flex flex-wrap items-center gap-3">
			<div class="grid min-w-0 flex-1 basis-60 gap-1">
				<Alert.Title>{describe(newer)}</Alert.Title>
				<Alert.Description>
					{unsaved ? 'You can combine them with yours.' : 'You still see the version before that.'}
				</Alert.Description>
			</div>
			<Button.Root size="sm" variant="outline" {loading} onclick={load}>
				<RefreshCwIcon data-icon="inline-start" />
				{unsaved ? 'Combine' : 'Show changes'}
			</Button.Root>
		</Alert.Root>
	{/if}
</div>
