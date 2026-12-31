<script lang="ts">
	import { Button, Code, CodeBlock, Link } from '@fykyby/svelte-ui';

	interface Props {
		/** Where Google sends admins back to. */
		redirectUri: string;
		/** The way that opens first. */
		kind?: 'login' | 'key';
		/** The email of the service account, if there is one. */
		account?: string;
	}

	/**
	 * How to set up Google Search Console, which takes a few steps outside of the CMS. The service
	 * account is only for those who can't use the login, so it isn't offered next to it.
	 */
	let { redirectUri, kind = 'login', account }: Props = $props();

	let way = $derived(kind);

	const loginEnv = `GOOGLE_CLIENT_ID="….apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="…"`;
	const loginCode = `createCms({
  // …
  searchConsole: searchConsole({
    clientId: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET
  })
});`;
	const keyEnv = `GOOGLE_SERVICE_ACCOUNT='{
  "type": "service_account",
  …
}'`;
	const keyCode = `createCms({
  // …
  searchConsole: searchConsole({
    key: GOOGLE_SERVICE_ACCOUNT,
    // Only if the property is a whole domain
    property: 'sc-domain:example.com'
  })
});`;

	const list = 'grid list-decimal grid-cols-1 gap-6 pl-5 marker:text-muted-foreground';
</script>

{#snippet external(href: string, text: string)}
	<Link.Root {href} target="_blank">{text}</Link.Root>
{/snippet}

{#snippet enableApi()}
	<li>
		<h3 class="font-medium">Turn On the API</h3>
		<p class="mt-1 text-muted-foreground">
			Choose or create a project in Google Cloud, and enable the
			{@render external(
				'https://console.cloud.google.com/apis/library/searchconsole.googleapis.com',
				'Google Search Console API'
			)} for it.
		</p>
	</li>
{/snippet}

{#snippet other(text: string, label: string, next: typeof way)}
	<div class="grid gap-3 border-t pt-6">
		<p class="text-muted-foreground">{text}</p>
		<div>
			<Button.Root variant="outline" size="sm" onclick={() => (way = next)}>{label}</Button.Root>
		</div>
	</div>
{/snippet}

{#if way === 'login'}
	<ol class={list}>
		{@render enableApi()}
		<li>
			<h3 class="font-medium">Set Up the Login Screen</h3>
			<p class="mt-1 text-muted-foreground">
				In the same project, open
				{@render external('https://console.cloud.google.com/auth/branding', 'Branding')} and enter a name
				and your email. Choose External as the audience.
			</p>
			<p class="mt-2 text-muted-foreground">
				Then open
				{@render external('https://console.cloud.google.com/auth/audience', 'Audience')} and choose Publish
				app. Otherwise the login ends after 7 days.
			</p>
		</li>
		<li class="min-w-0">
			<h3 class="font-medium">Create a Client</h3>
			<p class="mt-1 mb-3 text-muted-foreground">
				Open
				{@render external('https://console.cloud.google.com/auth/clients', 'Clients')}, choose
				Create client and the type Web application, and add this under Authorized redirect URIs:
			</p>
			<CodeBlock.Root code={redirectUri} />
			<p class="mt-3 text-muted-foreground">
				Copy the client ID and the client secret. Google shows the secret only once.
			</p>
		</li>
		<li class="min-w-0">
			<h3 class="font-medium">Put Both on the Server</h3>
			<p class="mt-1 mb-3 text-muted-foreground">
				This and the next step are for whoever looks after the site's server and code. Save them as
				environment variables, on the page that your hosting has for these, or in a
				<Code.Root>.env</Code.Root> file. Never add them to the site's code.
			</p>
			<CodeBlock.Root title=".env" code={loginEnv} />
		</li>
		<li class="min-w-0">
			<h3 class="font-medium">Use Them in the App</h3>
			<p class="mt-1 mb-3 text-muted-foreground">
				Pass them to <Code.Root>createCms</Code.Root>, unless the code does that already, and
				restart the app. This dialog then has a button to connect your Google account.
			</p>
			<CodeBlock.Root code={loginCode} />
		</li>
	</ol>
	{@render other(
		'If nobody can log in with Google here, an account for programs works too.',
		'Use a service account',
		'key'
	)}
{:else}
	<p class="text-muted-foreground">
		A service account is for programs, so nobody has to log in. Search Console often refuses new
		ones, and says that their email was not found. The Google login doesn't have this problem.
	</p>
	<ol class={list}>
		{@render enableApi()}
		<li>
			<h3 class="font-medium">Create a Key</h3>
			<p class="mt-1 text-muted-foreground">
				Create a
				{@render external(
					'https://console.cloud.google.com/iam-admin/serviceaccounts',
					'service account'
				)} in the same project. It needs no roles. Open it, and under Keys choose Add key, Create new
				key and JSON. The file is like a password, and can only be downloaded once: you need it in step
				4.
			</p>
		</li>
		<li>
			<h3 class="font-medium">Give It Access to the Site</h3>
			<p class="mt-1 text-muted-foreground">
				In
				{@render external('https://search.google.com/search-console', 'Search Console')}, open
				Settings, then Users and permissions, and add the email of the service account{#if account},
					<span class="break-words">{account}</span>,{/if} with full permission. Only owners of the property
				can do this. If it says that the email was not found, try again after a few hours, or use the
				Google login instead.
			</p>
		</li>
		<li class="min-w-0">
			<h3 class="font-medium">Put the Key on the Server</h3>
			<p class="mt-1 text-muted-foreground">
				This and the next step are for whoever looks after the site's server and code. Open the
				downloaded file in a text editor, copy everything in it, and save it as an environment
				variable. If your hosting has a page for these, paste it there as it is.
			</p>
			<p class="mt-2 mb-3 text-muted-foreground">
				In a <Code.Root>.env</Code.Root> file, put it between single quotes. Double quotes would break
				the key.
			</p>
			<CodeBlock.Root title=".env" code={keyEnv} />
			<p class="mt-3 text-muted-foreground">
				Then delete the downloaded file, or keep it where you keep passwords. Never add it to the
				site's code.
			</p>
		</li>
		<li class="min-w-0">
			<h3 class="font-medium">Use It in the App</h3>
			<p class="mt-1 mb-3 text-muted-foreground">
				Pass the variable to <Code.Root>createCms</Code.Root>, unless the code does that already,
				and restart the app. This page then shows the numbers.
			</p>
			<CodeBlock.Root code={keyCode} />
		</li>
	</ol>
	{@render other(
		'With the Google login, an admin connects their own account instead.',
		'Use the Google login',
		'login'
	)}
{/if}
