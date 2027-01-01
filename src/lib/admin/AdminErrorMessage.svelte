<script lang="ts">
	import { Button, EmptyState } from '@fykyby/svelte-ui';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import { describeError } from '../core/errors.js';
	import { ADMIN_PATH } from '../core/paths.js';

	interface Props {
		status: number;
		/** What the code says about it, such as `Item not found`. */
		message: string | undefined;
		/** Of the heading. */
		level: 1 | 2;
	}

	let { status, message, level }: Props = $props();

	const { title, text } = $derived(describeError(status));
	// SvelteKit's own text for what nobody expected says nothing, and some only repeat the title.
	const details = $derived(status < 500 && message && message !== title ? message : text);
</script>

<svelte:head>
	<title>{title} - CMS</title>
</svelte:head>

<EmptyState.Root>
	<EmptyState.Icon><TriangleAlertIcon /></EmptyState.Icon>
	<EmptyState.Header>
		<EmptyState.Title {level}>{title}</EmptyState.Title>
		<EmptyState.Description>{details}</EmptyState.Description>
	</EmptyState.Header>
	<EmptyState.Actions>
		<Button.Root href={ADMIN_PATH}>Back to the admin panel</Button.Root>
	</EmptyState.Actions>
</EmptyState.Root>
