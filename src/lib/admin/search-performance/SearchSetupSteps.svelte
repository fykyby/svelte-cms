<script lang="ts">
	import MarkedText from '../MarkedText.svelte';
	import { m } from '../../paraglide/messages.js';
	import { Code, CodeBlock, Link } from '@fykyby/svelte-ui';

	/** How to get a service account for Google, which takes a few steps outside of the CMS. */

	const env = `GOOGLE_SERVICE_ACCOUNT='{
  "type": "service_account",
  …
}'`;
	const code = `createCms({
  // …
  searchConsole: searchConsole({
    key: GOOGLE_SERVICE_ACCOUNT,
    property: SEARCH_CONSOLE_PROPERTY
  })
});`;
	const domainEnv = `SEARCH_CONSOLE_PROPERTY="sc-domain:example.com"`;

	const API_PAGES = [
		'https://console.cloud.google.com/apis/library/searchconsole.googleapis.com',
		'https://console.cloud.google.com/apis/library/siteverification.googleapis.com'
	];
	const ACCOUNTS_PAGE = 'https://console.cloud.google.com/iam-admin/serviceaccounts';
</script>

<ol class="grid list-decimal grid-cols-1 gap-6 pl-5 marker:text-muted-foreground">
	<li>
		<h3 class="font-medium">{m.turn_on_two_apis()}</h3>
		<p class="mt-1 text-muted-foreground">
			<MarkedText text={m.enable_both_apis()}>
				{#snippet children(part: string, number: number)}
					<Link.Root href={API_PAGES[number]} target="_blank">{part}</Link.Root>
				{/snippet}
			</MarkedText>
		</p>
	</li>
	<li>
		<h3 class="font-medium">{m.create_a_service_account()}</h3>
		<p class="mt-1 text-muted-foreground">
			<MarkedText text={m.create_service_account_steps()}>
				{#snippet children(part: string)}
					<Link.Root href={ACCOUNTS_PAGE} target="_blank">{part}</Link.Root>
				{/snippet}
			</MarkedText>
		</p>
	</li>
	<li>
		<h3 class="font-medium">{m.download_its_key()}</h3>
		<p class="mt-1 text-muted-foreground">
			{m.click_the_email_of_the_account_and()}
		</p>
	</li>
	<li class="min-w-0">
		<h3 class="font-medium">{m.put_the_key_on_the_server()}</h3>
		<p class="mt-1 text-muted-foreground">
			{m.this_and_the_next_step_are_for()}
		</p>
		<p class="mt-2 mb-3 text-muted-foreground">
			<MarkedText text={m.in_an_env_file()}>
				{#snippet children(part: string)}<Code.Root>{part}</Code.Root>{/snippet}
			</MarkedText>
		</p>
		<CodeBlock.Root title=".env" code={env} />
		<p class="mt-3 text-muted-foreground">
			{m.then_delete_the_downloaded_file_or_keep()}
		</p>
	</li>
	<li class="min-w-0">
		<h3 class="font-medium">{m.use_it_in_the_app()}</h3>
		<p class="mt-1 mb-3 text-muted-foreground">
			<MarkedText text={m.pass_the_variable_to()}>
				{#snippet children(part: string)}<Code.Root>{part}</Code.Root>{/snippet}
			</MarkedText>
		</p>
		<CodeBlock.Root {code} />
	</li>
	<li>
		<h3 class="font-medium">{m.verify_the_site()}</h3>
		<p class="mt-1 text-muted-foreground">
			{m.open_this_dialog_again_on_the_live()}
		</p>
	</li>
</ol>

<section class="border-t pt-6">
	<h3 class="font-medium">{m.for_a_whole_domain()}</h3>
	<p class="mt-1 text-muted-foreground">
		{m.the_steps_above_show_the_numbers_of()}
	</p>
	<p class="mt-2 mb-3 text-muted-foreground">
		<MarkedText text={m.add_this_environment_variable()}>
			{#snippet children(part: string)}<Code.Root>{part}</Code.Root>{/snippet}
		</MarkedText>
	</p>
	<CodeBlock.Root title=".env" code={domainEnv} />
</section>
