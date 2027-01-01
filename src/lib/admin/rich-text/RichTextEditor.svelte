<script lang="ts">
	import { Editor } from '@tiptap/core';
	import { NodeSelection } from '@tiptap/pm/state';
	import { StarterKit } from '@tiptap/starter-kit';
	import { getAllContexts, untrack } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { isLink } from '../../core/links.js';
	import type { MediaItem } from '../../core/media.js';
	import { readRichText, type StoredRichText } from '../../core/rich-text.js';
	import MediaPicker from '../media/MediaPicker.svelte';
	import { createImageNode } from './image-node.svelte.js';
	import { ImageRow } from './image-row-node.js';
	import LinkDialog from './LinkDialog.svelte';
	import RichTextToolbar from './RichTextToolbar.svelte';

	interface Props {
		label: string;
		/** Whether it can have images. */
		images: boolean;
		/** Only read at the start. After that, the editor has the text. */
		value: StoredRichText;
		invalid: boolean;
	}

	let { label, images, value = $bindable(), invalid }: Props = $props();

	const context = getAllContexts();

	let editor = $state.raw<Editor>();
	let revision = $state(0);
	let dialog = $state.raw<
		| { type: 'link'; href: string; withText: boolean }
		| { type: 'image'; current: string; use: (id: string) => void }
	>();

	function closeDialog() {
		dialog = undefined;
		editor?.view.focus();
	}

	const editorProps = $derived({
		attributes: {
			'aria-label': label,
			'aria-multiline': 'true',
			'aria-invalid': String(invalid),
			// Muted text, as on the page, would look like a placeholder here. Items have no space between
			// them on the page either.
			class:
				'prose min-h-48 max-w-none text-foreground rounded-field glass-thin px-4 py-3 focus-ring invalid-ring [&_li>p]:m-0'
		},
		handleKeyDown: (_: unknown, event: KeyboardEvent) => {
			if (event.key !== 'k' || !(event.metaKey || event.ctrlKey)) return false;
			event.preventDefault();
			editLink();
			return true;
		}
	});

	const start: Attachment<HTMLElement> = (element) =>
		untrack(() => {
			const saved = $state.snapshot(value);
			const created = new Editor({
				element,
				// An empty document has no paragraph to type in, so the editor makes its own.
				content: saved.content.length ? saved : null,
				extensions: [
					StarterKit.configure({
						code: false,
						codeBlock: false,
						horizontalRule: false,
						strike: false,
						underline: false,
						dropcursor: { color: false, width: 4, class: 'drop-line rounded-control bg-primary' },
						heading: { levels: [2, 3] },
						link: { openOnClick: false, isAllowedUri: (url) => isLink(url) }
					}),
					...(images
						? [
								createImageNode({
									context,
									revision: () => revision,
									onpick: (current, use) => (dialog = { type: 'image', current, use })
								}),
								ImageRow
							]
						: [])
				],
				// From the start, as styles that are added later would fade in.
				editorProps,
				onUpdate: ({ editor }) => (value = readRichText(editor.getJSON(), { images })),
				onTransaction: () => (revision += 1)
			});
			editor = created;

			return () => {
				editor = undefined;
				created.destroy();
			};
		});

	$effect(() => {
		editor?.setOptions({ editorProps });
	});

	function editLink() {
		if (!editor) return;
		const { href } = editor.getAttributes('link') as { href?: string };
		dialog = { type: 'link', href: href ?? '', withText: !href && editor.state.selection.empty };
	}

	function saveLink({ href, text }: { href: string; text: string }) {
		if (dialog?.type !== 'link') return;
		const chain = editor?.chain();
		if (dialog.withText) {
			// Without the mark afterwards, or what is typed next would be part of the link.
			chain
				?.insertContent({ type: 'text', text, marks: [{ type: 'link', attrs: { href } }] })
				.unsetMark('link')
				.run();
		} else chain?.extendMarkRange('link').setLink({ href }).run();
	}

	const removeLink = () => editor?.chain().extendMarkRange('link').unsetLink().run();

	const addImage = () =>
		(dialog = {
			type: 'image',
			current: '',
			use: (id) => {
				if (!editor) return;
				const image = { type: 'image', attrs: { id, caption: '' } };
				const { selection } = editor.state;
				// A new image goes below a selected one, instead of taking its place.
				if (selection instanceof NodeSelection) {
					const { $from: from, to } = selection;
					const inRow = from.parent.type.name === 'imageRow';
					editor.commands.insertContentAt(inRow ? from.after() : to, image);
				} else editor.commands.insertContent(image);
			}
		});
</script>

<div class="grid grid-cols-1 gap-2">
	{#if editor}
		<RichTextToolbar
			{editor}
			{revision}
			{label}
			onlink={editLink}
			onimage={images ? addImage : undefined}
		/>
	{/if}
	<!-- Images have a line of their own when another one is dropped beside them. -->
	<div class="relative [&:has([data-drop-side])>.drop-line]:hidden" {@attach start}></div>
</div>

{#if dialog?.type === 'link'}
	<LinkDialog
		href={dialog.href}
		withText={dialog.withText}
		onsave={saveLink}
		onremove={removeLink}
		onclose={closeDialog}
	/>
{:else if dialog?.type === 'image'}
	<MediaPicker
		imagesOnly
		current={dialog.current}
		onselect={({ id }: MediaItem) => dialog?.type === 'image' && dialog.use(id)}
		onclose={closeDialog}
	/>
{/if}
