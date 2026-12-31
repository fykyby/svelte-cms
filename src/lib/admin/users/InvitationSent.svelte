<script lang="ts">
	import { Button, CopyButton, Dialog, Field, InputGroup } from '@fykyby/svelte-ui';
	import { INVITATION_DAYS, type SentInvitation } from '../../core/users.js';

	let { sent, ondone }: { sent: SentInvitation; ondone: () => void } = $props();
</script>

<!-- What a dialog shows once there is a link for someone. It can't be shown again later. -->
<Dialog.Header>
	<Dialog.Title>
		{sent.upgraded ? 'User Added' : sent.link ? 'Send Them This Link' : 'Invitation Sent'}
	</Dialog.Title>
	<Dialog.Description>
		{#if sent.upgraded}
			{sent.email} already has an account on the site, and can use the admin panel with it now.
		{:else if sent.link}
			We couldn't email {sent.email}, so send them the link yourself. It works once, for
			{INVITATION_DAYS} days, and isn't shown again.
		{:else}
			We emailed {sent.email} a link to create their account. It works once, for {INVITATION_DAYS} days.
		{/if}
	</Dialog.Description>
</Dialog.Header>
{#if sent.link}
	<Field.Root>
		<Field.Label>Invitation link</Field.Label>
		<InputGroup.Root>
			<InputGroup.Input readonly value={sent.link} />
			<CopyButton.Root value={sent.link} size="icon-sm" />
		</InputGroup.Root>
	</Field.Root>
{/if}
<Dialog.Footer>
	<Button.Root onclick={ondone}>Done</Button.Root>
</Dialog.Footer>
