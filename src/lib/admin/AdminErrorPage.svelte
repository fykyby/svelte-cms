<script lang="ts">
	import type { CmsConfig } from '../core/config.js';
	import { canUseAdmin } from '../remote/auth.remote.js';
	import AdminErrorMessage from './AdminErrorMessage.svelte';
	import AdminPage from './AdminPage.svelte';
	import AdminShell from './AdminShell.svelte';

	interface Props {
		config: CmsConfig;
		status: number;
		message: string | undefined;
	}

	/** An error in the admin panel. Keeps the sidebar if it can still be loaded. */
	let { config, status, message }: Props = $props();

	const hasShell = $derived(await canUseAdmin());
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

{#snippet alone()}
	<main class="grid min-h-dvh place-items-center p-6">
		<AdminErrorMessage {status} {message} level={1} />
	</main>
{/snippet}

{#if hasShell}
	<svelte:boundary>
		<AdminShell {config}>
			<AdminPage title="Error" fill>
				<div class="grid flex-1 place-items-center">
					<AdminErrorMessage {status} {message} level={2} />
				</div>
			</AdminPage>
		</AdminShell>
		{#snippet failed()}{@render alone()}{/snippet}
	</svelte:boundary>
{:else}
	{@render alone()}
{/if}
