<script lang="ts">
	import { goto } from '$app/navigation';

	/** Replaces the address in the browser's history, so that Back doesn't return to it. */
	let { to, reload = false }: { to: string; reload?: boolean } = $props();

	$effect(() => {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		if (to.startsWith('/') && !reload) void goto(to, { replace: true });
		else location.replace(to);
	});
</script>
