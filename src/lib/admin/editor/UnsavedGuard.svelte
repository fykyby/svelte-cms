<script lang="ts">
	import { AlertDialog, Button } from '@fykyby/svelte-ui';
	import { beforeNavigate, goto } from '$app/navigation';
	import { m } from '../../paraglide/messages.js';
	import { LOGIN_PATH } from '../../core/paths.js';

	/** Asks before leaving a page with unsaved changes. */
	let { unsaved }: { unsaved: boolean } = $props();

	let destination = $state.raw<URL>();
	let open = $state(false);
	let leaving = false;

	const loggedOut = $derived(destination?.pathname === LOGIN_PATH);

	beforeNavigate(({ to, willUnload, cancel }) => {
		if (!unsaved || leaving) return;
		cancel();
		// When the tab closes or loads another site, the browser asks by itself.
		if (willUnload || !to) return;
		destination = to.url;
		open = true;
	});

	function leave() {
		leaving = true;
		open = false;
	}

	function finish() {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- already a full address
		if (leaving && destination) void goto(destination);
	}
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && finish()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			{#if loggedOut}
				<AlertDialog.Title>{m.youre_logged_out()}</AlertDialog.Title>
				<AlertDialog.Description>
					{m.to_keep_your_unsaved_changes_stay_here()}
				</AlertDialog.Description>
			{:else}
				<AlertDialog.Title>{m.leave_without_saving()}</AlertDialog.Title>
				<AlertDialog.Description>{m.your_changes_will_be_lost()}</AlertDialog.Description>
			{/if}
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{m.stay_here()}</AlertDialog.Cancel>
			<Button.Root variant="destructive" onclick={leave}>{m.leave()}</Button.Root>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
