<script lang="ts">
	import { Button, Dialog, ItemList } from '@fykyby/svelte-ui';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import type { LaunchCheck } from '../../core/launch.js';
	import DialogScroll from '../DialogScroll.svelte';

	let { checks, onclose }: { checks: LaunchCheck[]; onclose: () => void } = $props();

	let open = $state(true);
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>Launch Checklist</Dialog.Title>
			<Dialog.Description>What to look at before visitors come.</Dialog.Description>
		</Dialog.Header>
		<DialogScroll>
			<ItemList.Root>
				{#each checks as { label, text, done, elsewhere } (label)}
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
						{#if elsewhere && !done}
							<ItemList.Actions>
								<Button.Root
									variant="outline"
									size="sm"
									href={elsewhere.href}
									aria-label="{elsewhere.label}: {label}"
								>
									{elsewhere.label}
								</Button.Root>
							</ItemList.Actions>
						{/if}
					</ItemList.Item>
				{/each}
			</ItemList.Root>
		</DialogScroll>
	</Dialog.Content>
</Dialog.Root>
