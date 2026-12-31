<script lang="ts">
	import { Breadcrumb, Footer, Header, ThemeToggle } from '@fykyby/svelte-ui';
	import type { LayoutProps } from '#lib/index.ts';
	import { page } from '$app/state';
	import type { main } from './main.ts';

	let {
		siteName,
		menu,
		footerColumns,
		copyright,
		breadcrumbs,
		children
	}: LayoutProps<typeof main> = $props();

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
		{/snippet}
	</Footer.Root>
</div>
