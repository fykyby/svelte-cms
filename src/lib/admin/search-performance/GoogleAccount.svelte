<script lang="ts">
	import { Button, Field, Select, Spinner, toast } from '@fykyby/svelte-ui';
	import {
		chooseSearchProperty,
		disconnectGoogle,
		getSearchProperties
	} from '../../remote/admin-search-performance.remote.js';
	import ConfirmDialog from '../ConfirmDialog.svelte';
	import FormAlerts from '../FormAlerts.svelte';

	/** The connected account, and which of its sites this one is. */
	let { account, property }: { account: string; property?: string } = $props();

	const uid = $props.id();
	const save = chooseSearchProperty.for(uid);
	const disconnect = disconnectGoogle.for(uid);
	// Not awaited, so that the dialog opens at once.
	const properties = getSearchProperties();
	const options = $derived(properties.current?.data ?? []);
	const problem = $derived(
		properties.error ? "Google couldn't be asked for your sites." : properties.current?.problem
	);

	let saveElement = $state<HTMLFormElement>();
	let disconnectElement = $state<HTMLFormElement>();
	let chosen = $derived(property ?? '');
	let confirming = $state(false);

	const saveForm = save.enhance(async (form) => {
		if ((await form.submit()) && save.result) toast.success('Site saved');
		else chosen = property ?? '';
	});
	const disconnectForm = disconnect.enhance(async (form) => {
		if ((await form.submit()) && disconnect.result) toast.success('Google disconnected');
	});

	/** `sc-domain:` is only how Google writes it. */
	const toLabel = (value: string) =>
		value.startsWith('sc-domain:') ? `${value.slice('sc-domain:'.length)} (whole domain)` : value;
</script>

<div
	class="flex flex-wrap items-center justify-between gap-3 rounded-panel border p-(--panel-padding)"
>
	<div class="grid min-w-0 gap-1">
		<p class="font-medium">Connected</p>
		<p class="break-words text-muted-foreground">{account}</p>
	</div>
	<form {...disconnectForm} bind:this={disconnectElement}>
		<Button.Root
			variant="outline"
			loading={!!disconnect.pending}
			onclick={() => (confirming = true)}
		>
			Disconnect
		</Button.Root>
	</form>
</div>

<form {...saveForm} bind:this={saveElement} class="grid gap-3">
	<FormAlerts issues={save.fields.allIssues()} />
	<input type="hidden" name={save.fields.property.as('text').name} value={chosen} />
	<Field.Root>
		<Field.Label>Site in Search Console</Field.Label>
		<Select.Root
			type="single"
			disabled={!options.length || !!save.pending}
			bind:value={
				() => chosen,
				(value) => {
					if (value === chosen) return;
					chosen = value;
					// The input gets the new value first.
					setTimeout(() => saveElement?.requestSubmit());
				}
			}
		>
			<Select.Trigger class="w-full">
				<span class="truncate">{chosen ? toLabel(chosen) : 'Choose a site'}</span>
			</Select.Trigger>
			<Select.Content>
				{#each options as value (value)}
					<Select.Item {value} label={toLabel(value)}>{toLabel(value)}</Select.Item>
				{/each}
			</Select.Content>
		</Select.Root>
		{#if problem}
			<Field.Error errors={[problem]} />
		{:else if !properties.current}
			<Field.Description class="flex items-center gap-2">
				<Spinner.Root label="" /> Asking Google for your sites…
			</Field.Description>
		{:else if !options.length}
			<Field.Description>
				This account has no sites in Search Console. Add this one there, or connect another account.
			</Field.Description>
		{:else if !chosen}
			<Field.Description>The numbers show once you choose which of them this is.</Field.Description>
		{/if}
	</Field.Root>
</form>

{#if confirming}
	<ConfirmDialog
		title="Disconnect Google?"
		description="The admin panel no longer shows how people find the site. Nothing changes in Search Console, and you can connect it again."
		action="Disconnect"
		destructive
		onconfirm={() => disconnectElement?.requestSubmit()}
		onclose={() => (confirming = false)}
	/>
{/if}
