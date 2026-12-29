<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import type { PageSummary } from '../../core/page-settings.js';
	import { createPublishForm } from './publish-form.js';

	let { page, disabled }: { page: PageSummary; disabled: boolean } = $props();

	const uid = $props.id();
	const { publish, form } = createPublishForm(uid, () => page);
</script>

<form {...form}>
	<input {...publish.fields.id.as('hidden', page.id)} />
	<Button.Root type="submit" loading={!!publish.pending} {disabled}>Publish</Button.Root>
</form>
