<script lang="ts">
	import { AlertDialog, Button } from '@fykyby/svelte-ui';
	import { beforeNavigate, goto } from '$app/navigation';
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
				<AlertDialog.Title>You're logged out</AlertDialog.Title>
				<AlertDialog.Description>
					To keep your unsaved changes, stay here, log in from another tab, then save again.
				</AlertDialog.Description>
			{:else}
				<AlertDialog.Title>Leave without saving?</AlertDialog.Title>
				<AlertDialog.Description>Your changes will be lost.</AlertDialog.Description>
			{/if}
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>Stay here</AlertDialog.Cancel>
			<Button.Root variant="destructive" onclick={leave}>Leave</Button.Root>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
