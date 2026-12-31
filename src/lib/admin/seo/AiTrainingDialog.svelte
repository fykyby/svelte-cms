<script lang="ts">
	import { Button, Dialog, Field, Switch, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { saveAiTrainingSchema } from '../../core/site-settings.js';
	import { saveAiTraining } from '../../remote/admin-site-settings.remote.js';
	import FormAlerts from '../FormAlerts.svelte';

	let { current, onclose }: { current: boolean; onclose: () => void } = $props();

	let open = $state(true);
	let blocked = $state(untrack(() => current));

	const uid = $props.id();
	const save = saveAiTraining.for(uid);

	const form = save.preflight(saveAiTrainingSchema).enhance(async (form) => {
		if (!(await form.submit()) || !save.result) return;
		toast.success(save.result.blocked ? 'AI training blocked' : 'AI training allowed');
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>AI Training</Dialog.Title>
			<Dialog.Description>
				Asks crawlers like GPTBot and ClaudeBot not to collect the site's texts to train AI models.
				Search engines and AI assistants that look things up can still find the site. Not every
				crawler does what it is asked.
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={save.fields.allIssues()} />
			<Field.Root>
				<div class="flex items-center gap-3">
					<Switch.Root name={save.fields.blocked.as('checkbox').name} bind:checked={blocked} />
					<Field.Label>Block AI training</Field.Label>
				</div>
			</Field.Root>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!save.pending}>Save</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
