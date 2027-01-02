<script lang="ts">
	import { Button, Dialog, Field, Select, Textarea, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import {
		OWNER_KINDS,
		saveIdentitySchema,
		type OwnerKind,
		type SiteIdentity
	} from '../../core/site-identity.js';
	import { saveIdentity } from '../../remote/admin-site-settings.remote.js';
	import DialogScroll from '../DialogScroll.svelte';
	import MediaControl from '../editor/MediaControl.svelte';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	interface Props {
		identity: SiteIdentity;
		/** The id of an image. */
		logo: string | null;
		onclose: () => void;
	}

	let { identity, logo, onclose }: Props = $props();

	let open = $state(true);
	let kind = $state(untrack(() => identity.kind));
	let image = $state(untrack(() => logo ?? ''));

	const uid = $props.id();
	const save = saveIdentity.for(uid);

	const form = save.preflight(saveIdentitySchema).enhance(async (form) => {
		if (!(await form.submit()) || !save.result) return;
		toast.success(m.identity_saved());
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>{m.identity()}</Dialog.Title>
			<Dialog.Description>
				{m.tells_search_engines_whose_site_this_is()}
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="flex flex-col gap-(--card-padding) cms-tall:min-h-0" novalidate>
			<FormAlerts issues={save.fields.issues()} />
			<DialogScroll>
				<FormField
					label={m.name()}
					description={m.also_shown_with_shared_links()}
					{...save.fields.name.as('text', identity.name)}
					issues={save.fields.name.issues()}
				/>
				<Field.Root>
					<Field.Label>{m.who_runs_the_site()}</Field.Label>
					<Select.Root type="single" name={save.fields.kind.as('text').name} bind:value={kind}>
						<Select.Trigger class="w-full">{OWNER_KINDS[kind]()}</Select.Trigger>
						<Select.Content>
							{#each Object.keys(OWNER_KINDS) as OwnerKind[] as value (value)}
								<Select.Item {value} label={OWNER_KINDS[value]()}>
									{OWNER_KINDS[value]()}
								</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</Field.Root>
				<input type="hidden" name={save.fields.logo.as('text').name} value={image} />
				<MediaControl
					kind="image"
					label={kind === 'Person' ? m.photo() : m.logo()}
					bind:value={image}
					issues={save.fields.logo.issues()?.map(({ message }) => message)}
				/>
				<FormField
					label={m.email()}
					{...save.fields.email.as('text', identity.email)}
					issues={save.fields.email.issues()}
				/>
				<FormField
					label={m.phone()}
					description={m.with_the_country_code_such_as_48()}
					{...save.fields.phone.as('text', identity.phone)}
					issues={save.fields.phone.issues()}
				/>
				<Field.Root>
					<Field.Label>{m.profiles()}</Field.Label>
					<Textarea.Root {...save.fields.profiles.as('text', identity.profiles.join('\n'))} />
					<Field.Description>
						{m.official_pages_elsewhere_such_as_on_linkedin()}
					</Field.Description>
					<Field.Error errors={save.fields.profiles.issues()?.map(({ message }) => message)} />
				</Field.Root>
			</DialogScroll>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!save.pending}>{m.save()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
