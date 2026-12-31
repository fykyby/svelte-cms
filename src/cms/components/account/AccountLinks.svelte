<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import { getVisitor, logOut } from '../../actions/account.remote.ts';

	const user = $derived(await getVisitor());
</script>

<!-- For the header. Small screens have room for one button, and find the others on the pages. -->
{#if user}
	<Button.Root href="/account" variant="outline" size="sm" title="Your account" class="max-w-40">
		<span class="truncate">{user.name}</span>
	</Button.Root>
	<!-- Sent by the browser itself, like in `AccountSettings`. -->
	<form method={logOut.method} action={logOut.action} class="hidden @4xl/header:block">
		<Button.Root type="submit" variant="ghost" size="sm">Log out</Button.Root>
	</form>
{:else}
	<Button.Root href="/login" variant="outline" size="sm">Log in</Button.Root>
	<Button.Root href="/sign-up" size="sm" class="hidden @4xl/header:inline-flex">
		Sign up
	</Button.Root>
{/if}
