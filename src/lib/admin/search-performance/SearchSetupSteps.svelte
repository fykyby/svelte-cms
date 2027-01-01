<script lang="ts">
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
</script>

{#snippet external(href: string, text: string)}
	<Link.Root {href} target="_blank">{text}</Link.Root>
{/snippet}

<ol class="grid list-decimal grid-cols-1 gap-6 pl-5 marker:text-muted-foreground">
	<li>
		<h3 class="font-medium">Turn On Two APIs</h3>
		<p class="mt-1 text-muted-foreground">
			Choose or create a project in Google Cloud, and enable both for it: the
			{@render external(
				'https://console.cloud.google.com/apis/library/searchconsole.googleapis.com',
				'Google Search Console API'
			)} and the
			{@render external(
				'https://console.cloud.google.com/apis/library/siteverification.googleapis.com',
				'Site Verification API'
			)}.
		</p>
	</li>
	<li>
		<h3 class="font-medium">Create a Service Account</h3>
		<p class="mt-1 text-muted-foreground">
			This is an account for programs, so nobody has to log in. In the same project, open
			{@render external(
				'https://console.cloud.google.com/iam-admin/serviceaccounts',
				'Service accounts'
			)}, choose Create service account, and enter a name. Skip the rest, as it needs no roles.
		</p>
	</li>
	<li>
		<h3 class="font-medium">Download Its Key</h3>
		<p class="mt-1 text-muted-foreground">
			Click the email of the account and open Keys. Choose Add key, Create new key and JSON. The
			file is like a password, and can only be downloaded once.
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
			In a <Code.Root>.env</Code.Root> file, put it between single quotes. Double quotes would break the
			key.
		</p>
		<CodeBlock.Root title=".env" code={env} />
		<p class="mt-3 text-muted-foreground">
			Then delete the downloaded file, or keep it where you keep passwords. Never add it to the
			site's code.
		</p>
	</li>
	<li class="min-w-0">
		<h3 class="font-medium">Use It in the App</h3>
		<p class="mt-1 mb-3 text-muted-foreground">
			Pass the variable to <Code.Root>createCms</Code.Root>, unless the code does that already, and
			restart the app. <Code.Root>SEARCH_CONSOLE_PROPERTY</Code.Root> is only for a whole domain, as described
			below, and can be missing.
		</p>
		<CodeBlock.Root {code} />
	</li>
	<li>
		<h3 class="font-medium">Verify the Site</h3>
		<p class="mt-1 text-muted-foreground">
			Open this dialog again on the live site, and choose Verify this site. You don't have to add
			anything in Search Console.
		</p>
	</li>
</ol>

<section class="border-t pt-6">
	<h3 class="font-medium">For a Whole Domain</h3>
	<p class="mt-1 text-muted-foreground">
		The steps above show the numbers of one address, which is enough for most sites. Only choose the
		whole domain to see those of all of its subdomains together, such as www and blog. You need
		access to the DNS settings of the domain for it.
	</p>
	<p class="mt-2 mb-3 text-muted-foreground">
		Add this environment variable next to the key, and restart the app. Put your main domain in
		place of example.com, without <Code.Root>https://</Code.Root> or <Code.Root>www.</Code.Root>.
		This dialog then shows the DNS record to add, and where.
	</p>
	<CodeBlock.Root title=".env" code={domainEnv} />
</section>
