<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import { Button, CopyButton, Dialog } from '@fykyby/svelte-ui';

	let { codes, title, ondone }: { codes: string[]; title: string; ondone: () => void } = $props();
</script>

<!-- What a dialog shows once there are new backup codes. They can't be shown again later. -->
<Dialog.Header>
	<Dialog.Title>{title}</Dialog.Title>
	<Dialog.Description>
		{m.save_these_backup_codes_somewhere_safe_each()}
	</Dialog.Description>
</Dialog.Header>
<ul
	aria-label={m.backup_codes_list()}
	class="grid grid-cols-2 justify-items-center gap-3 rounded-card bg-fill p-(--panel-padding) font-mono text-subhead"
>
	{#each codes as code (code)}<li>{code}</li>{/each}
</ul>
<Dialog.Footer>
	<CopyButton.Root value={codes.join('\n')} variant="outline">{m.copy_codes()}</CopyButton.Root>
	<Button.Root onclick={ondone}>{m.done()}</Button.Root>
</Dialog.Footer>
