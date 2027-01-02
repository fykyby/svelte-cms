<script lang="ts">
	import {
		Alert,
		Button,
		DescriptionList,
		Dialog,
		Field,
		Switch,
		Textarea,
		toast
	} from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { showMoment } from '../../core/admin-dates.js';
	import { updateMediaSchema, type MediaItem } from '../../core/media.js';
	import { listMedia, updateMedia } from '../../remote/admin-media.remote.js';
	import { getAccess } from '../access.js';
	import DialogScroll from '../DialogScroll.svelte';
	import FormField from '../FormField.svelte';
	import AccessSelect from './AccessSelect.svelte';
	import MediaDetails from './MediaDetails.svelte';
	import MediaPreview from './MediaPreview.svelte';

	interface Props {
		item: MediaItem;
		onclose: () => void;
		/** Called instead of `onclose` when someone wants to delete the file. */
		ondelete: () => void;
	}

	let { item, onclose, ondelete }: Props = $props();

	const userAccess = getAccess();
	const canEdit = $derived(userAccess.can('media.edit'));

	let open = $state(true);
	let deleting = false;
	let previewing = $state(false);
	let decorative = $state(untrack(() => item.decorative));
	let access = $state(untrack(() => item.access));

	function askToDelete() {
		deleting = true;
		open = false;
	}

	function finish() {
		if (deleting) ondelete();
		else onclose();
	}

	const uid = $props.id();
	const update = updateMedia.for(uid);

	const form = update.preflight(updateMediaSchema).enhance(async (form) => {
		if (!(await form.submit().updates(listMedia)) || !update.result) return;
		toast.success(item.image ? 'Image saved' : 'File saved');
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && finish()}>
	<Dialog.Content class="flex flex-col sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>{item.image ? 'Image' : 'File'}</Dialog.Title>
			<Dialog.Description>
				<MediaDetails {item} explain />
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="flex flex-col gap-(--card-padding) cms-tall:min-h-0" novalidate>
			{#each update.fields.issues() ?? [] as { message } (message)}
				<Alert.Root variant="destructive" role="alert">
					<Alert.Title>{message}</Alert.Title>
				</Alert.Root>
			{/each}
			<input {...update.fields.id.as('hidden', item.id)} />
			<DialogScroll>
				{#if item.image}
					<button
						type="button"
						class="rounded-card focus-ring transition-opacity duration-200 ease-glass hover:opacity-80"
						title="Preview"
						aria-label="Preview {item.name}"
						onclick={() => (previewing = true)}
					>
						<img
							src={item.image.src}
							srcset={item.image.srcset}
							sizes="(min-width: 640px) 400px, 100vw"
							alt=""
							class="max-h-64 w-full rounded-card bg-fill object-contain"
						/>
					</button>
				{/if}
				<!-- Turns the inputs off for those who can only look at it. -->
				<fieldset disabled={!canEdit} class="contents">
					<FormField
						label="Name"
						description={item.image
							? 'Only shown here, to find the image.'
							: 'Can be shown on the site, next to the link.'}
						{...update.fields.name.as('text', item.name)}
						issues={update.fields.name.issues()}
					/>
					{#if item.image}
						<Field.Root>
							<div class="flex items-center gap-3">
								<Switch.Root
									name={update.fields.decorative.as('checkbox').name}
									bind:checked={decorative}
								/>
								<Field.Label>Only decoration</Field.Label>
							</div>
							<Field.Description>
								For images that say nothing, such as a pattern. Screen readers skip them.
							</Field.Description>
						</Field.Root>
					{/if}
					{#if item.image && !decorative}
						<Field.Root>
							<Field.Label>Alt text</Field.Label>
							<Textarea.Root {...update.fields.alt.as('text', item.image.alt)} />
							<Field.Description>
								Describes the image to people who can't see it, and to search engines.
							</Field.Description>
							<Field.Error errors={update.fields.alt.issues()?.map(({ message }) => message)} />
						</Field.Root>
					{/if}
					{#if userAccess.can('media.publish')}
						<AccessSelect
							name={update.fields.access.as('text').name}
							isImage={!!item.image}
							bind:value={access}
						/>
					{:else}
						<input {...update.fields.access.as('hidden', item.access)} />
					{/if}
				</fieldset>
				{#if access !== 'public' && item.access === 'public'}
					<p class="text-footnote text-muted-foreground">
						Its old addresses stop working. Browsers and other sites can still have copies from
						before.
					</p>
				{/if}
				<DescriptionList.Root variant="grid">
					<DescriptionList.Item term="Uploaded">
						{showMoment(item.createdAt)}
					</DescriptionList.Item>
				</DescriptionList.Root>
			</DialogScroll>
			{#if canEdit || userAccess.can('media.delete')}
				<Dialog.Footer>
					{#if userAccess.can('media.delete')}
						<Button.Root variant="outline" onclick={askToDelete}>Delete</Button.Root>
					{/if}
					{#if canEdit}
						<Button.Root type="submit" loading={!!update.pending}>Save</Button.Root>
					{/if}
				</Dialog.Footer>
			{/if}
		</form>
	</Dialog.Content>
</Dialog.Root>

{#if previewing && item.image}
	<MediaPreview {item} image={item.image} onclose={() => (previewing = false)} />
{/if}
