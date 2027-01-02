<script lang="ts">
	import { Button, Field, InputGroup } from '@fykyby/svelte-ui';
	import RefreshIcon from '@lucide/svelte/icons/refresh-cw';
	import type { ComponentProps } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { createSlugId, SLUG_LABELS } from '../../core/slugs.js';

	type Props = ComponentProps<typeof InputGroup.Input> & {
		collection: CollectionDefinition;
		description?: string;
		issues?: { message: string }[];
		/** Puts a new ID in the field. */
		ongenerate: (id: string) => void;
	};

	let { collection, description, issues = [], ongenerate, ...input }: Props = $props();
</script>

<Field.Root>
	<Field.Label>{SLUG_LABELS[collection.slug]()}</Field.Label>
	<InputGroup.Root>
		<InputGroup.Input {...input} />
		{#if collection.slug === 'id'}
			<Button.Root
				variant="ghost"
				size="icon-sm"
				aria-label={m.generate_another_id()}
				onclick={() => ongenerate(createSlugId())}
			>
				<RefreshIcon />
			</Button.Root>
		{/if}
	</InputGroup.Root>
	{#if description}
		<Field.Description>{description}</Field.Description>
	{/if}
	<Field.Error errors={issues.map(({ message }) => message)} />
</Field.Root>
