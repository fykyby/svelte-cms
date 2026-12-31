<script lang="ts">
	import { Button, Dialog, Field, Select, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import type { CmsConfig } from '../../core/config.js';
	import { sharedBlockPath } from '../../core/paths.js';
	import { createSharedBlockSchema } from '../../core/shared-blocks.js';
	import { createSharedBlock } from '../../remote/admin-shared-blocks.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	let { config, onclose }: { config: CmsConfig; onclose: () => void } = $props();

	let open = $state(true);
	/** The id of the new block. */
	let created: string | undefined;

	const types = $derived(
		config.blocks
			.filter(({ definition }) => !definition.item)
			.map(({ definition: { name, label } }) => ({ value: name, label }))
	);
	let type = $state(untrack(() => types[0]?.value ?? ''));

	const uid = $props.id();
	const create = createSharedBlock.for(uid);

	const form = create.preflight(createSharedBlockSchema).enhance(async (form) => {
		if (!(await form.submit().updates()) || !create.result) return;
		toast.success('Shared block created');
		created = create.result.id;
		open = false;
	});

	function finish() {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		if (created) void goto(sharedBlockPath(created));
		else onclose();
	}
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && finish()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>New Shared Block</Dialog.Title>
			<Dialog.Description>
				Its content is the same on every page you add it to. Visitors never see its name.
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={create.fields.issues()} />
			<FormField
				label="Name"
				{...create.fields.name.as('text')}
				issues={create.fields.name.issues()}
			/>
			<Field.Root>
				<Field.Label>Block</Field.Label>
				<Select.Root type="single" name={create.fields.type.as('text').name} bind:value={type}>
					<Select.Trigger class="w-full">
						{types.find(({ value }) => value === type)?.label ?? 'Choose a block'}
					</Select.Trigger>
					<Select.Content>
						{#each types as { value, label } (value)}
							<Select.Item {value} {label}>{label}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
				<Field.Error errors={create.fields.type.issues()?.map(({ message }) => message)} />
			</Field.Root>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!create.pending}>Create block</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
