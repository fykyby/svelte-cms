<script lang="ts">
	import { Button, CopyButton, Dialog, Field, InputGroup } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { INVITATION_DAYS, type SentInvitation } from '../../core/users.js';

	let { sent, ondone }: { sent: SentInvitation; ondone: () => void } = $props();
</script>

<!-- What a dialog shows once there is a link for someone. It can't be shown again later. -->
<Dialog.Header>
	<Dialog.Title>
		{sent.upgraded ? m.user_added() : sent.link ? m.send_them_this_link() : m.invitation_sent()}
	</Dialog.Title>
	<Dialog.Description>
		{#if sent.upgraded}
			{m.already_has_an_account_on_the_site({ email: sent.email })}
		{:else if sent.link}
			{m.we_couldnt_email_so_send_them_the({ email: sent.email, invitationDays: INVITATION_DAYS })}
		{:else}
			{m.we_emailed_a_link_to_create_their({ email: sent.email, invitationDays: INVITATION_DAYS })}
		{/if}
	</Dialog.Description>
</Dialog.Header>
{#if sent.link}
	<Field.Root>
		<Field.Label>{m.invitation_link()}</Field.Label>
		<InputGroup.Root>
			<InputGroup.Input readonly value={sent.link} />
			<CopyButton.Root value={sent.link} size="icon-sm" />
		</InputGroup.Root>
	</Field.Root>
{/if}
<Dialog.Footer>
	<Button.Root onclick={ondone}>{m.done()}</Button.Root>
</Dialog.Footer>
