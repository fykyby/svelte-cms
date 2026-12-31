<script lang="ts">
	import { Code, CodeBlock, Link, Tabs } from '@fykyby/svelte-ui';

	interface Props {
		/** Where Google sends admins back to. */
		redirectUri: string;
		/** The way that opens first. */
		kind?: 'login' | 'key';
		/** The email of the service account, if there is one. */
		account?: string;
	}

	/** How to set up Google Search Console, which takes a few steps outside of the CMS. */
	let { redirectUri, kind = 'login', account }: Props = $props();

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
		<h3 class="font-medium">Turn on the API</h3>
		<p class="mt-1 text-muted-foreground">
			Choose or create a project in Google Cloud, and enable the
			{@render external(
				'https://console.cloud.google.com/apis/library/searchconsole.googleapis.com',
				'Google Search Console API'
			)} for it.
		</p>
	</li>
{/snippet}

<Tabs.Root value={kind}>
	<Tabs.List class="w-full">
		<Tabs.Trigger value="login">Google login</Tabs.Trigger>
		<Tabs.Trigger value="key">Service account</Tabs.Trigger>
	</Tabs.List>
	<Tabs.Content value="login" class="pt-4">
		<ol class={list}>
			{@render enableApi()}
			<li>
				<h3 class="font-medium">Set up the login screen</h3>
				<p class="mt-1 text-muted-foreground">
					In the same project, open
					{@render external('https://console.cloud.google.com/auth/branding', 'Branding')} and enter a
					name and your email. Choose External as the audience.
				</p>
				<p class="mt-2 text-muted-foreground">
					Then open
					{@render external('https://console.cloud.google.com/auth/audience', 'Audience')} and choose
					Publish app. Otherwise the login ends after 7 days.
				</p>
			</li>
			<li class="min-w-0">
				<h3 class="font-medium">Create a client</h3>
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
				<h3 class="font-medium">Put both on the server</h3>
				<p class="mt-1 mb-3 text-muted-foreground">
					This and the next step are for whoever looks after the site's server and code. Save them
					as environment variables, on the page that your hosting has for these, or in a
					<Code.Root>.env</Code.Root> file. Never add them to the site's code.
				</p>
				<CodeBlock.Root title=".env" code={loginEnv} />
			</li>
			<li class="min-w-0">
				<h3 class="font-medium">Use them in the app</h3>
				<p class="mt-1 mb-3 text-muted-foreground">
					Pass them to <Code.Root>createCms</Code.Root>, unless the code does that already, and
					restart the app. This dialog then has a button to connect your Google account.
				</p>
				<CodeBlock.Root code={loginCode} />
			</li>
		</ol>
	</Tabs.Content>
	<Tabs.Content value="key" class="pt-4">
		<p class="mb-6 text-muted-foreground">
			An account for programs, so nobody has to log in. Search Console often refuses new ones, and
			says that their email was not found. The Google login doesn't have this problem.
		</p>
		<ol class={list}>
			{@render enableApi()}
			<li>
				<h3 class="font-medium">Create a key</h3>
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
				<h3 class="font-medium">Give it access to the site</h3>
				<p class="mt-1 text-muted-foreground">
					In
					{@render external('https://search.google.com/search-console', 'Search Console')}, open
					Settings, then Users and permissions, and add the email of the service account{#if account},
						<span class="break-words">{account}</span>,{/if} with full permission. Only owners of the
					property can do this. If it says that the email was not found, try again after a few hours,
					or use the Google login instead.
				</p>
			</li>
			<li class="min-w-0">
				<h3 class="font-medium">Put the key on the server</h3>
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
				<h3 class="font-medium">Use it in the app</h3>
				<p class="mt-1 mb-3 text-muted-foreground">
					Pass the variable to <Code.Root>createCms</Code.Root>, unless the code does that already,
					and restart the app. “Search performance” is then in the menu on the left.
				</p>
				<CodeBlock.Root code={keyCode} />
			</li>
		</ol>
	</Tabs.Content>
</Tabs.Root>
