<script lang="ts">
	import { Button, Dialog, Field, Label, RadioGroup } from '@fykyby/svelte-ui';
	import type { Choices, Side } from '../../core/merge.js';
	import type { DescribedConflict } from './describe-changes.js';

	interface Props {
		conflicts: DescribedConflict[];
		onresolve: (choices: Choices) => void;
		/** Called once it has faded out. Without a choice, everything stays as it was. */
		onclose: () => void;
	}

	/** Asks which version to keep of what someone else changed and saved in the meantime. */
	let { conflicts, onresolve, onclose }: Props = $props();

	const uid = $props.id();
	let open = $state(true);
	let choices = $state<Record<string, Side>>({});

	const SIDES: { side: Side; label: string }[] = [
		{ side: 'mine', label: 'Keep yours' },
		{ side: 'theirs', label: 'Keep theirs' }
	];

	function resolve(event: SubmitEvent) {
		event.preventDefault();
		// It can still be sent while it fades out.
		if (!open) return;
		open = false;
		onresolve(Object.fromEntries(conflicts.map(({ key }) => [key, choices[key] ?? 'mine'])));
	}
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>Someone else changed this too</Dialog.Title>
			<Dialog.Description>
				They saved while you were editing, so nothing of yours is saved yet. Choose what to keep
				where you both changed the same thing. All other changes are combined.
			</Dialog.Description>
		</Dialog.Header>
		<!-- The buttons of the dialog stay in view. -->
		<form
			id={uid}
			onsubmit={resolve}
			class="relative max-h-80 min-h-16 divide-y overflow-y-auto rounded-panel border"
		>
			{#each conflicts as conflict, index (conflict.key)}
				<Field.Root class="p-(--panel-padding)">
					<Field.Label>{conflict.label}</Field.Label>
					<RadioGroup.Root
						bind:value={
							() => choices[conflict.key] ?? 'mine', (side) => (choices[conflict.key] = side)
						}
					>
						{#each SIDES as { side, label } (side)}
							{const id = $derived(`${uid}-${index}-${side}`)}
							<div class="flex items-start gap-2">
								<RadioGroup.Item value={side} {id} aria-describedby="{id}-changes" />
								<div class="grid min-w-0 gap-1">
									<Label.Root for={id}>{label}</Label.Root>
									<div id="{id}-changes" class="text-footnote text-muted-foreground">
										{#each conflict[side] as change, line (line)}
											<p class="line-clamp-2 wrap-anywhere">{change}</p>
										{/each}
									</div>
								</div>
							</div>
						{/each}
					</RadioGroup.Root>
				</Field.Root>
			{/each}
		</form>
		<Dialog.Footer>
			<Dialog.Close>
				{#snippet child({ props })}
					<Button.Root {...props} variant="outline">Cancel</Button.Root>
				{/snippet}
			</Dialog.Close>
			<Button.Root type="submit" form={uid}>Combine changes</Button.Root>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
