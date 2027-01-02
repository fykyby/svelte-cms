<script lang="ts">
	import { Field, Select } from '@fykyby/svelte-ui';
	import { MEDIA_ACCESS, type MediaAccess } from '../../core/media.js';

	interface Props {
		value: MediaAccess;
		/** In a form. */
		name?: string;
	}

	/** Chooses who can open a file. */
	let { value = $bindable(), name }: Props = $props();

	const DESCRIPTIONS: Record<MediaAccess, string> = {
		public: 'Everyone who has its address can open it.',
		private: "Only for the admin panel. Visitors can't see it, so no page can use it."
	};
	const levels = Object.keys(MEDIA_ACCESS) as MediaAccess[];
</script>

<Field.Root>
	<Field.Label>Access</Field.Label>
	<Select.Root type="single" {name} bind:value>
		<Select.Trigger class="w-full">{MEDIA_ACCESS[value]}</Select.Trigger>
		<Select.Content>
			{#each levels as level (level)}
				<Select.Item value={level} label={MEDIA_ACCESS[level]}>{MEDIA_ACCESS[level]}</Select.Item>
			{/each}
		</Select.Content>
	</Select.Root>
	<Field.Description>{DESCRIPTIONS[value]}</Field.Description>
</Field.Root>
