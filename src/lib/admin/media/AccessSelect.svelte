<script lang="ts">
	import { Field, Select } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { MEDIA_ACCESS, type MediaAccess } from '../../core/media.js';
	import { getAccess } from '../access.js';
	import { getUploadOptions } from '../../remote/admin-media.remote.js';

	interface Props {
		value: MediaAccess;
		/** In a form. */
		name?: string;
		/** Images can't be only for visitors who are logged in. */
		isImage?: boolean;
	}

	/** Chooses who can open a file. */
	let { value = $bindable(), name, isImage = false }: Props = $props();

	const DESCRIPTIONS: Record<MediaAccess, string> = {
		public: m.everyone_who_has_its_address_can_open(),
		'logged-in': m.visitors_have_to_log_in_to_download(),
		private: m.only_for_the_admin_panel_visitors_cant()
	};
	const seesPrivate = getAccess().can('private-media.view');
	const { hasVisitors } = $derived(await getUploadOptions());
	const canLogIn = $derived(!isImage && hasVisitors);
	const levels = $derived(
		(Object.keys(MEDIA_ACCESS) as MediaAccess[]).filter(
			(level) =>
				value === level || (level === 'logged-in' ? canLogIn : level !== 'private' || seesPrivate)
		)
	);
</script>

<Field.Root>
	<Field.Label>{m.access()}</Field.Label>
	<Select.Root type="single" {name} bind:value>
		<Select.Trigger class="w-full">{MEDIA_ACCESS[value]()}</Select.Trigger>
		<Select.Content>
			{#each levels as level (level)}
				<Select.Item value={level} label={MEDIA_ACCESS[level]()}>
					{MEDIA_ACCESS[level]()}
				</Select.Item>
			{/each}
		</Select.Content>
	</Select.Root>
	<Field.Description>{DESCRIPTIONS[value]}</Field.Description>
</Field.Root>
