<script lang="ts">
	import { Button, Dialog, Field, Select, TagsInput, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import {
		INTENTS,
		MAX_PHRASE_LENGTH,
		type FocusTarget,
		type SearchFocus
	} from '../../core/search-focus.js';
	import { saveSearchFocus } from '../../remote/admin-search-focus.remote.js';
	import DialogScroll from '../DialogScroll.svelte';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	interface Props {
		target: FocusTarget;
		current: SearchFocus;
		onclose: () => void;
	}

	/** Changes what a page or an item should be found for. */
	let { target, current, onclose }: Props = $props();

	let open = $state(true);
	let more = $state(untrack(() => [...current.more]));
	let intent = $state<string>(untrack(() => current.intent));
	const intents = [
		{ value: '', label: m.not_set() },
		...Object.entries(INTENTS).map(([value, label]) => ({ value, label: label() }))
	];

	const uid = $props.id();
	const save = saveSearchFocus.for(uid);

	const form = save.enhance(async (form) => {
		if (!(await form.submit()) || !save.result) return;
		toast.success(m.phrases_saved());
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>{m.search_phrases()}</Dialog.Title>
			<Dialog.Description>
				{m.what_people_should_find_this_for_it({ kind: target.kind })}
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="flex flex-col gap-(--card-padding) cms-tall:min-h-0" novalidate>
			<input {...save.fields.kind.as('hidden', target.kind)} />
			<input {...save.fields.id.as('hidden', target.id)} />
			<input {...save.fields.more.as('hidden', JSON.stringify(more))} />
			<DialogScroll>
				<div class="grid grid-cols-1 gap-6">
					<FormAlerts issues={save.fields.issues()} />
					<FormField
						label={m.main_phrase()}
						description={m.what_people_type_to_find_it_such()}
						{...save.fields.phrase.as('text', current.phrase)}
						issues={save.fields.phrase.issues()}
					/>
					<Field.Root>
						<Field.Label>{m.more_phrases()}</Field.Label>
						<TagsInput.Root
							bind:value={more}
							validate={(phrase: string) => phrase.length <= MAX_PHRASE_LENGTH}
						/>
						<Field.Description>
							{m.optional_others_that_belong_to_it_press()}
						</Field.Description>
						<Field.Error errors={save.fields.more.issues()?.map(({ message }) => message)} />
					</Field.Root>
					<Field.Root>
						<Field.Label>{m.what_people_want()}</Field.Label>
						<Select.Root
							type="single"
							name={save.fields.intent.as('text').name}
							bind:value={intent}
						>
							<Select.Trigger class="w-full">
								{intents.find(({ value }) => value === intent)?.label}
							</Select.Trigger>
							<Select.Content>
								{#each intents as { value, label } (value)}
									<Select.Item {value} {label}>{label}</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
						<Field.Description>
							{m.optional_someone_who_wants_to_learn_needs()}
						</Field.Description>
					</Field.Root>
				</div>
			</DialogScroll>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!save.pending}>{m.save()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
