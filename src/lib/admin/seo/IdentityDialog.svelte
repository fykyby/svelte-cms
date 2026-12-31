<script lang="ts">
	import { Button, Dialog, Field, Select, Textarea, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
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
		toast.success('Identity saved');
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>Identity</Dialog.Title>
			<Dialog.Description>
				Tells search engines whose site this is. Visitors don't see it on the pages, but everything
				here is public. Only the name is needed.
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="flex flex-col gap-(--card-padding) cms-tall:min-h-0" novalidate>
			<FormAlerts issues={save.fields.issues()} />
			<DialogScroll>
				<FormField
					label="Name"
					description="Also shown with shared links."
					{...save.fields.name.as('text', identity.name)}
					issues={save.fields.name.issues()}
				/>
				<Field.Root>
					<Field.Label>Who runs the site</Field.Label>
					<Select.Root type="single" name={save.fields.kind.as('text').name} bind:value={kind}>
						<Select.Trigger class="w-full">{OWNER_KINDS[kind]}</Select.Trigger>
						<Select.Content>
							{#each Object.keys(OWNER_KINDS) as OwnerKind[] as value (value)}
								<Select.Item {value} label={OWNER_KINDS[value]}>{OWNER_KINDS[value]}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</Field.Root>
				<input type="hidden" name={save.fields.logo.as('text').name} value={image} />
				<MediaControl
					kind="image"
					label={kind === 'Person' ? 'Photo' : 'Logo'}
					bind:value={image}
					issues={save.fields.logo.issues()?.map(({ message }) => message)}
				/>
				<FormField
					label="Email"
					{...save.fields.email.as('text', identity.email)}
					issues={save.fields.email.issues()}
				/>
				<FormField
					label="Phone"
					description="With the country code, such as +48 123 456 789."
					{...save.fields.phone.as('text', identity.phone)}
					issues={save.fields.phone.issues()}
				/>
				<Field.Root>
					<Field.Label>Profiles</Field.Label>
					<Textarea.Root {...save.fields.profiles.as('text', identity.profiles.join('\n'))} />
					<Field.Description>
						Official pages elsewhere, such as on LinkedIn. One full address on each line.
					</Field.Description>
					<Field.Error errors={save.fields.profiles.issues()?.map(({ message }) => message)} />
				</Field.Root>
			</DialogScroll>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!save.pending}>Save</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
