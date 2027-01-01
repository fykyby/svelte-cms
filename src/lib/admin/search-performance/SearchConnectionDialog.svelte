<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import {
		getSearchConnection,
		verifySearchSite
	} from '../../remote/admin-search-performance.remote.js';
	import DialogScroll from '../DialogScroll.svelte';
	import FormAlerts from '../FormAlerts.svelte';
	import SearchDnsRecord from './SearchDnsRecord.svelte';
	import SearchSetupSteps from './SearchSetupSteps.svelte';

	/** Connects Google Search Console by verifying the site, or says how to set it up. */
	let { onclose }: { onclose: () => void } = $props();

	let open = $state(true);
	let showsSteps = $state(false);

	const { account, property, method, isVerified } = $derived(await getSearchConnection());
	/** `sc-domain:` is only how Google writes it. */
	const site = $derived(property.replace(/^sc-domain:/, ''));

	const uid = $props.id();
	const verify = verifySearchSite.for(uid);
	const form = verify.enhance(async (form) => {
		if ((await form.submit()) && verify.result) toast.success('Site verified');
	});
</script>

{#snippet details()}
	<dl class="grid gap-4 rounded-panel border p-(--panel-padding)">
		<div class="grid gap-1">
			<dt class="font-medium">{method === 'dns' ? 'Whole domain' : 'Site'}</dt>
			<dd class="break-words text-muted-foreground">{site}</dd>
		</div>
		<div class="grid gap-1">
			<dt class="font-medium">Service account</dt>
			<dd class="break-words text-muted-foreground">{account}</dd>
		</div>
		<div class="grid gap-1">
			<dt class="font-medium">Status</dt>
			<dd class="text-muted-foreground">{isVerified ? 'Verified' : 'Not verified yet'}</dd>
		</div>
	</dl>
{/snippet}

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-2xl">
		<Dialog.Header>
			<Dialog.Title>Google Search Console</Dialog.Title>
			<Dialog.Description>
				{#if isVerified && !showsSteps}
					Google shows the numbers of this site to the service account of the app.
				{:else}
					Shows here how people find the site in Google.
				{/if}
			</Dialog.Description>
		</Dialog.Header>

		{#if !account || showsSteps}
			<DialogScroll><SearchSetupSteps /></DialogScroll>
			{#if account}
				<Dialog.Footer>
					<Button.Root variant="outline" onclick={() => (showsSteps = false)}>Back</Button.Root>
				</Dialog.Footer>
			{/if}
		{:else}
			{#if method === 'dns' && !isVerified}
				<DialogScroll>
					{@render details()}
					<SearchDnsRecord />
				</DialogScroll>
			{:else}
				{@render details()}
				<p class="text-muted-foreground">
					{#if !isVerified}
						The CMS adds a tag to the home page, and Google checks that it is there. Visitors don't
						see it. The site has to be online at this address. The first numbers can take a few
						days.
					{:else if method === 'dns'}
						Keep the DNS record, or Google takes the access away. If the numbers stop, verify the
						domain again.
					{:else}
						The CMS keeps a tag for Google on the home page. If the numbers stop, verify the site
						again.
					{/if}
				</p>
			{/if}
			<form {...form} class="grid gap-6">
				<FormAlerts issues={verify.fields.allIssues()} />
				<Dialog.Footer>
					<Button.Root variant="ghost" onclick={() => (showsSteps = true)}>Setup steps</Button.Root>
					<Button.Root
						type="submit"
						variant={isVerified ? 'outline' : 'default'}
						loading={!!verify.pending}
					>
						{isVerified ? 'Verify again' : `Verify this ${method === 'dns' ? 'domain' : 'site'}`}
					</Button.Root>
				</Dialog.Footer>
			</form>
		{/if}
	</Dialog.Content>
</Dialog.Root>
