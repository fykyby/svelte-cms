<script lang="ts">
	import { Button, Checkbox, Field, Input, Table, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { m } from '../../paraglide/messages.js';
	import { ROLES_PATH } from '../../core/paths.js';
	import {
		ACTIONS,
		ALL_COLLECTIONS,
		itemPermission,
		listPermissionAreas,
		type Action,
		type PermissionArea
	} from '../../core/permissions.js';
	import { saveRoleSchema, type Role } from '../../core/roles.js';
	import { saveRole } from '../../remote/admin-roles.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import { getConfig } from '../config-context.js';
	import UnsavedGuard from '../editor/UnsavedGuard.svelte';
	import FormAlerts from '../FormAlerts.svelte';
	import TablePanel from '../table/TablePanel.svelte';
	import Toolbar from '../Toolbar.svelte';

	let { role }: { role: Role } = $props();

	const LABELS: Record<Action, string> = {
		view: m.view_action(),
		edit: m.edit(),
		publish: m.publish(),
		delete: m.delete_()
	};
	const groups = listPermissionAreas(getConfig().collections ?? []);

	// Also keeps those of collections that are no longer in the config.
	const allowed = new SvelteSet<string>(untrack(() => role.permissions));
	let name = $state(untrack(() => role.name));
	const permissions = $derived(JSON.stringify([...allowed].sort()));
	const content = $derived(JSON.stringify([name, permissions]));
	let saved = $state(untrack(() => content));

	/** What all collections have, each has too. */
	const isInherited = ({ collection }: PermissionArea, action: Action) =>
		!!collection && allowed.has(itemPermission(ALL_COLLECTIONS, action));

	/** Nothing can be done with private items that someone can't see. */
	const needsView = ({ collection, permissions }: PermissionArea, action: Action) =>
		!!collection?.private &&
		action !== 'view' &&
		!allowed.has(permissions.view ?? '') &&
		!allowed.has(itemPermission(ALL_COLLECTIONS, 'view'));

	function isAllowed(area: PermissionArea, action: Action): boolean {
		if (needsView(area, action)) return false;
		return isInherited(area, action) || allowed.has(area.permissions[action] ?? '');
	}

	function allow(permission: string, isOn: boolean) {
		if (isOn) allowed.add(permission);
		else allowed.delete(permission);
	}

	const uid = $props.id();
	const save = saveRole.for(uid);

	const form = save.preflight(saveRoleSchema).enhance(async (form) => {
		const sent = content;
		if (!(await form.submit()) || !save.result) return;
		saved = sent;
		toast.success(m.role_saved());
	});
</script>

<UnsavedGuard unsaved={content !== saved} />

{#snippet actions()}
	<Button.Root type="submit" form={uid} disabled={content === saved} loading={!!save.pending}>
		{m.save()}
	</Button.Root>
{/snippet}

<AdminPage
	title={m.role_title({ name: role.name })}
	back={{ href: ROLES_PATH, label: m.back_to_roles() }}
	fill
>
	<Toolbar {actions} docked />
	<form {...form} id={uid} class="grid max-w-(--reading-width) gap-6" novalidate>
		<FormAlerts issues={save.fields.issues()} />
		<FormAlerts issues={save.fields.permissions.issues()} />
		<input {...save.fields.id.as('hidden', role.id)} />
		<input {...save.fields.permissions.as('hidden', permissions)} />
		<Field.Root>
			<Field.Label>{m.name()}</Field.Label>
			<Input.Root
				name={save.fields.name.as('text').name}
				autocomplete="off"
				bind:value={() => name, (value) => (name = String(value ?? ''))}
			/>
			<Field.Description>
				{m.changes_work_at_once_for_everyone_with()}
			</Field.Description>
			<Field.Error errors={save.fields.name.issues()?.map(({ message }) => message)} />
		</Field.Root>
	</form>

	<TablePanel>
		<Table.Header>
			<Table.Row>
				<Table.Head>{m.what()}</Table.Head>
				{#each ACTIONS as action (action)}
					<Table.Head class="text-center max-sm:px-1">{LABELS[action]}</Table.Head>
				{/each}
			</Table.Row>
		</Table.Header>
		{#each groups as group (group.label)}
			<Table.Body>
				<Table.Row>
					<Table.Cell colspan={ACTIONS.length + 1} class="text-muted-foreground">
						<h2 class="text-footnote font-medium">{group.label}</h2>
					</Table.Cell>
				</Table.Row>
				{#each group.areas as area (area.label + (area.collection?.name ?? ''))}
					<Table.Row>
						<Table.Cell class="w-full max-w-0">
							<div class="font-medium break-words whitespace-normal">{area.label}</div>
							{#if area.description}
								<div class="whitespace-normal text-muted-foreground">{area.description}</div>
							{/if}
						</Table.Cell>
						{#each ACTIONS as action (action)}
							{const permission = $derived(area.permissions[action])}
							<Table.Cell class="text-center max-sm:px-1">
								{#if permission}
									<Checkbox.Root
										class="mx-auto"
										aria-label="{area.label}: {LABELS[action]}"
										disabled={isInherited(area, action) || needsView(area, action)}
										bind:checked={() => isAllowed(area, action), (isOn) => allow(permission, isOn)}
									/>
								{/if}
							</Table.Cell>
						{/each}
					</Table.Row>
				{/each}
			</Table.Body>
		{/each}
	</TablePanel>
</AdminPage>
