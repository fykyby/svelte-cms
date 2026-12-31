<script lang="ts">
	import { goto } from '$app/navigation';
	import type { getPage } from '../remote/pages.remote.js';

	/** What says that a page is only for visitors who are logged in. */
	let { query }: { query: ReturnType<typeof getPage> } = $props();

	async function follow(page: typeof query, hasLeft: () => boolean) {
		// The browser may remember this from before a login, and would lead right back to it.
		await page.refresh();
		const result = await page;
		if (hasLeft() || !('loginAt' in result)) return;
		// What else it remembers may be from a login that ended, such as a name in the header.
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		await goto(result.loginAt, { replace: true, refreshAll: true });
	}

	$effect(() => {
		let left = false;
		// If it fails, the page that awaits the same query shows it.
		follow(query, () => left).catch(() => {});
		return () => {
			left = true;
		};
	});
</script>
