<script lang="ts">
	import { Breadcrumb, Footer, Header, ThemeToggle } from '@fykyby/svelte-ui';
	import { getLocations, type LayoutProps } from '#lib/index.ts';
	import { page } from '$app/state';
	import AccountLinks from '../components/account/AccountLinks.svelte';
	import type { main } from './main.ts';

	let {
		siteName,
		menu,
		footerColumns,
		copyright,
		breadcrumbs,
		children
	}: LayoutProps<typeof main> = $props();

	const locations = $derived(await getLocations());

	/** Links to pages that aren't live have no `href`. */
	const findWorking = <Link extends { href: string }>(links: Link[]) =>
		links.filter(({ href }) => href);
	const columns = $derived(
		footerColumns.map((column) => ({ ...column, links: findWorking(column.links) }))
	);
</script>

<!-- At least as high as the window, so that the footer is at the bottom of a short page too. -->
<div class="flex min-h-svh flex-col">
	<Header.Root>
		<Header.Brand href="/">{siteName}</Header.Brand>
		<Header.Nav>
			{#each findWorking(menu) as { label, href }, index (index)}
				<Header.NavLink {href} active={href === page.url.pathname}>{label}</Header.NavLink>
			{/each}
		</Header.Nav>
		<Header.Actions>
			<ThemeToggle.Root />
			<AccountLinks />
		</Header.Actions>
		<Header.MenuToggle />
	</Header.Root>

	<main class="flex-1">
		{#if breadcrumbs.length}
			<div class="page-container pt-6">
				<Breadcrumb.Root>
					<Breadcrumb.List>
						{#each breadcrumbs as { title, href }, index (href)}
							{#if index}<Breadcrumb.Separator />{/if}
							<Breadcrumb.Item>
								{#if index === breadcrumbs.length - 1}
									<Breadcrumb.Page>{title}</Breadcrumb.Page>
								{:else}
									<Breadcrumb.Link {href}>{title}</Breadcrumb.Link>
								{/if}
							</Breadcrumb.Item>
						{/each}
					</Breadcrumb.List>
				</Breadcrumb.Root>
			</div>
		{/if}
		{@render children()}
	</main>

	<Footer.Root {columns} copyright={copyright || undefined}>
		{#snippet brand()}
			<span class="text-headline text-foreground">{siteName}</span>
			{#each locations as { name, street, postalCode, city, phone, hours }, index (index)}
				<address class="mt-4 grid gap-1 text-subhead text-muted-foreground not-italic">
					{#if name && name !== siteName}<span class="font-medium">{name}</span>{/if}
					<span>{street}, {postalCode} {city}</span>
					{#if phone}<a href="tel:{phone.replace(/[^+\d]/g, '')}">{phone}</a>{/if}
					{#each hours as { label, opens, closes }, index (index)}
						<span>{label}: {opens}–{closes}</span>
					{/each}
				</address>
			{/each}
		{/snippet}
	</Footer.Root>
</div>
