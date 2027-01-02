<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import { Button, DropdownMenu } from '@fykyby/svelte-ui';
	import LinkIcon from '@lucide/svelte/icons/link-2';

	interface Props {
		/** What gets connected. */
		label: string;
		heading: string;
		options: { value: string; label: string }[];
		onselect: (value: string) => void;
	}

	let { label, heading, options, onselect }: Props = $props();
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button.Root {...props} variant="ghost" size="sm" aria-label={m.connect({ label })}>
				<LinkIcon data-icon="inline-start" />
				{m.connect_field()}
			</Button.Root>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="end" class="w-48">
		<DropdownMenu.Group>
			<DropdownMenu.GroupHeading>{heading}</DropdownMenu.GroupHeading>
			{#each options as { value, label } (value)}
				<DropdownMenu.Item onSelect={() => onselect(value)}>{label}</DropdownMenu.Item>
			{/each}
		</DropdownMenu.Group>
	</DropdownMenu.Content>
</DropdownMenu.Root>
