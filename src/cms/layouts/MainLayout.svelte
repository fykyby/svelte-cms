<script lang="ts">
	import { Footer, Header, ThemeToggle } from '@fykyby/svelte-ui';
	import type { LayoutProps } from '#lib/index.ts';
	import { page } from '$app/state';
	import type { main } from './main.ts';

	let { siteName, menu, footerColumns, copyright, children }: LayoutProps<typeof main> = $props();
</script>

<Header.Root>
	<Header.Brand href="/">{siteName}</Header.Brand>
	<Header.Nav>
		{#each menu as { label, href }, index (index)}
			<Header.NavLink {href} active={href === page.url.pathname}>{label}</Header.NavLink>
		{/each}
	</Header.Nav>
	<Header.Actions>
		<ThemeToggle.Root />
	</Header.Actions>
	<Header.MenuToggle />
</Header.Root>

<main>
	{@render children()}
</main>

<Footer.Root columns={footerColumns} copyright={copyright || undefined}>
	{#snippet brand()}
		<span class="text-headline text-foreground">{siteName}</span>
	{/snippet}
</Footer.Root>
