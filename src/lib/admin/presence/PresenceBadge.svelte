<script lang="ts">
	import { Badge } from '@fykyby/svelte-ui';
	import UsersIcon from '@lucide/svelte/icons/users';
	import { m } from '../../paraglide/messages.js';
	import { describeOthers, type Person } from '../../core/presence.js';

	/** Says who else has the same editor open. */
	let { others }: { others: Person[] } = $props();

	const label = $derived(describeOthers(others));
	const names = $derived(others.map(({ name, self }) => (self ? m.you_in_another_tab() : name)));
</script>

{#if label}
	<!-- Only the icon on phones, to leave room for the title. -->
	<Badge.Root variant="secondary" title={names.join(', ')}>
		<UsersIcon />
		<span class="max-w-48 truncate max-sm:sr-only">{label}</span>
	</Badge.Root>
{/if}
