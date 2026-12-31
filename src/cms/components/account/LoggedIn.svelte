<script lang="ts">
	import { Alert, Link } from '@fykyby/svelte-ui';
	import { getVisitor } from '../../actions/account.remote.ts';

	const user = $derived(await getVisitor());
</script>

<!-- The form still shows, to use another account. -->
{#if user}
	<Alert.Root>
		<Alert.Title>You are logged in as {user.name}</Alert.Title>
		<Alert.Description><Link.Root href="/account">Go to your account</Link.Root></Alert.Description>
	</Alert.Root>
{/if}
