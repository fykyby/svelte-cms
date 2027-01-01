<script lang="ts">
	import { Button, CopyButton, Dialog } from '@fykyby/svelte-ui';

	let { codes, title, ondone }: { codes: string[]; title: string; ondone: () => void } = $props();
</script>

<!-- What a dialog shows once there are new backup codes. They can't be shown again later. -->
<Dialog.Header>
	<Dialog.Title>{title}</Dialog.Title>
	<Dialog.Description>
		Save these backup codes somewhere safe. Each works once instead of a code from your app, such as
		when you lose your phone. They aren't shown again.
	</Dialog.Description>
</Dialog.Header>
<ul
	aria-label="Backup codes"
	class="grid grid-cols-2 justify-items-center gap-3 rounded-card bg-fill p-(--panel-padding) font-mono text-subhead"
>
	{#each codes as code (code)}<li>{code}</li>{/each}
</ul>
<Dialog.Footer>
	<CopyButton.Root value={codes.join('\n')} variant="outline">Copy codes</CopyButton.Root>
	<Button.Root onclick={ondone}>Done</Button.Root>
</Dialog.Footer>
