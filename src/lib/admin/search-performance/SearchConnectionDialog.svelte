<script lang="ts">
	import { Alert, Button, Dialog } from '@fykyby/svelte-ui';
	import type { GoogleLoginResult } from '../../core/search-performance.js';
	import {
		connectGoogle,
		getSearchConnection
	} from '../../remote/admin-search-performance.remote.js';
	import DialogScroll from '../DialogScroll.svelte';
	import FormAlerts from '../FormAlerts.svelte';
	import GoogleAccount from './GoogleAccount.svelte';
	import SearchSetupSteps from './SearchSetupSteps.svelte';

	interface Props {
		/** How it went, if Google just sent the admin back. */
		result?: GoogleLoginResult;
		onclose: () => void;
	}

	/** Connects Google Search Console, or says how to set it up. */
	let { result, onclose }: Props = $props();

	const PROBLEMS: Record<Exclude<GoogleLoginResult, 'connected'>, string> = {
		denied: 'Google was not connected, as the access was refused there.',
		incomplete: 'The access to Search Console was turned off. Leave it checked at Google.',
		expired: 'That took too long, or was started in another browser. Connect again.',
		failed: 'Google could not be connected. Try again, and check the client ID and secret.'
	};

	let open = $state(true);
	let showsSteps = $state(false);
	/** Until the browser has left for Google. */
	let leaving = $state(false);

	const connection = $derived(await getSearchConnection());
	const isLogin = $derived(connection.kind === 'login');
	const problem = $derived(result && result !== 'connected' ? PROBLEMS[result] : undefined);

	const uid = $props.id();
	const connect = connectGoogle.for(uid);
	const form = connect.enhance(async (form) => {
		// Nothing here changes until Google sends the browser back.
		if (!(await form.submit().updates()) || !connect.result) return;
		leaving = true;
		location.assign(connect.result.url);
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-2xl">
		<Dialog.Header>
			<Dialog.Title>Google Search Console</Dialog.Title>
			<Dialog.Description>
				{#if connection.kind === 'key'}
					The app uses the service account {connection.account}, and asks for {connection.property}.
				{:else}
					Shows here how people find the site in Google. The site has to be in Search Console
					already: the verification codes in the SEO settings help with that.
				{/if}
			</Dialog.Description>
		</Dialog.Header>

		{#if problem && !showsSteps}
			<Alert.Root variant="destructive" role="alert">
				<Alert.Title>{problem}</Alert.Title>
			</Alert.Root>
		{/if}

		{#if !isLogin || showsSteps}
			<DialogScroll>
				<SearchSetupSteps
					redirectUri={connection.redirectUri}
					kind={connection.kind}
					account={connection.kind === 'key' ? connection.account : undefined}
				/>
			</DialogScroll>
			{#if isLogin}
				<Dialog.Footer>
					<Button.Root variant="outline" onclick={() => (showsSteps = false)}>Back</Button.Root>
				</Dialog.Footer>
			{/if}
		{:else}
			{#if connection.account}
				<GoogleAccount account={connection.account} property={connection.property} />
			{:else}
				<p class="text-muted-foreground">
					Log in with a Google account that can open the site in Search Console. Google may warn
					that it hasn't verified the app: that is the one from your own Google Cloud project, so
					choose Advanced, and go on.
				</p>
			{/if}
			<form {...form} class="grid gap-6">
				<FormAlerts issues={connect.fields.allIssues()} />
				<Dialog.Footer>
					<Button.Root variant="ghost" onclick={() => (showsSteps = true)}>Setup steps</Button.Root>
					<Button.Root
						type="submit"
						variant={connection.account ? 'outline' : 'default'}
						loading={!!connect.pending || leaving}
					>
						{connection.account ? 'Connect again' : 'Connect with Google'}
					</Button.Root>
				</Dialog.Footer>
			</form>
		{/if}
	</Dialog.Content>
</Dialog.Root>
