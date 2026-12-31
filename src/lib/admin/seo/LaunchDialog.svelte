<script lang="ts">
	import { Button, Dialog, ItemList } from '@fykyby/svelte-ui';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import type { LaunchCheck } from '../../core/launch.js';
	import { SITE_SETTINGS_PATH } from '../../core/paths.js';
	import { getCurrentUser } from '../../remote/auth.remote.js';

	let { checks, onclose }: { checks: LaunchCheck[]; onclose: () => void } = $props();

	let open = $state(true);
	const isAdmin = $derived((await getCurrentUser()).role === 'admin');
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>Launch checklist</Dialog.Title>
			<Dialog.Description>
				What to look at before visitors come. {isAdmin
					? 'Most of it is in the site settings.'
					: 'Admins can change most of it in the site settings.'}
			</Dialog.Description>
		</Dialog.Header>
		<div class="min-h-0 overflow-y-auto rounded-panel border px-4 py-1">
			<ItemList.Root>
				{#each checks as { label, text, done } (label)}
					<ItemList.Item>
						<ItemList.Media>
							{#if done}
								<CircleCheckIcon class="size-5 text-success-text" aria-label="Done" />
							{:else}
								<CircleAlertIcon class="size-5 text-warning-text" aria-label="To do" />
							{/if}
						</ItemList.Media>
						<ItemList.Content class="min-w-0">
							<ItemList.Title>{label}</ItemList.Title>
							<ItemList.Description class="break-words">{text}</ItemList.Description>
						</ItemList.Content>
					</ItemList.Item>
				{/each}
			</ItemList.Root>
		</div>
		{#if isAdmin}
			<Dialog.Footer>
				<Button.Root variant="outline" href={SITE_SETTINGS_PATH}>Open settings</Button.Root>
			</Dialog.Footer>
		{/if}
	</Dialog.Content>
</Dialog.Root>
