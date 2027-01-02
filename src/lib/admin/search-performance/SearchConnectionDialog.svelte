<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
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
		if ((await form.submit()) && verify.result) toast.success(m.site_verified());
	});
</script>

{#snippet details()}
	<dl class="grid gap-4 rounded-panel border p-(--panel-padding)">
		<div class="grid gap-1">
			<dt class="font-medium">{method === 'dns' ? m.whole_domain() : m.site()}</dt>
			<dd class="break-words text-muted-foreground">{site}</dd>
		</div>
		<div class="grid gap-1">
			<dt class="font-medium">{m.service_account()}</dt>
			<dd class="break-words text-muted-foreground">{account}</dd>
		</div>
		<div class="grid gap-1">
			<dt class="font-medium">{m.status()}</dt>
			<dd class="text-muted-foreground">{isVerified ? m.verified() : m.not_verified_yet()}</dd>
		</div>
	</dl>
{/snippet}

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-2xl">
		<Dialog.Header>
			<Dialog.Title>{m.google_search_console()}</Dialog.Title>
			<Dialog.Description>
				{#if isVerified && !showsSteps}
					{m.google_shows_the_numbers_of_this_site()}
				{:else}
					{m.shows_here_how_people_find_the_site()}
				{/if}
			</Dialog.Description>
		</Dialog.Header>

		{#if !account || showsSteps}
			<DialogScroll><SearchSetupSteps /></DialogScroll>
			{#if account}
				<Dialog.Footer>
					<Button.Root variant="outline" onclick={() => (showsSteps = false)}>
						{m.back()}
					</Button.Root>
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
						{m.the_cms_adds_a_tag_to_the()}
					{:else if method === 'dns'}
						{m.keep_the_dns_record_or_google_takes()}
					{:else}
						{m.the_cms_keeps_a_tag_for_google()}
					{/if}
				</p>
			{/if}
			<form {...form} class="grid gap-6">
				<FormAlerts issues={verify.fields.allIssues()} />
				<Dialog.Footer>
					<Button.Root variant="ghost" onclick={() => (showsSteps = true)}>
						{m.setup_steps()}
					</Button.Root>
					<Button.Root
						type="submit"
						variant={isVerified ? 'outline' : 'default'}
						loading={!!verify.pending}
					>
						{isVerified
							? m.verify_again()
							: method === 'dns'
								? m.verify_this_domain()
								: m.verify_this_site()}
					</Button.Root>
				</Dialog.Footer>
			</form>
		{/if}
	</Dialog.Content>
</Dialog.Root>
