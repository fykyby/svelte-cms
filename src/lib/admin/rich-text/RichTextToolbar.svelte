<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import { Button, Separator } from '@fykyby/svelte-ui';
	import BoldIcon from '@lucide/svelte/icons/bold';
	import Heading2Icon from '@lucide/svelte/icons/heading-2';
	import Heading3Icon from '@lucide/svelte/icons/heading-3';
	import ImageIcon from '@lucide/svelte/icons/image';
	import ItalicIcon from '@lucide/svelte/icons/italic';
	import LinkIcon from '@lucide/svelte/icons/link';
	import ListIcon from '@lucide/svelte/icons/list';
	import ListOrderedIcon from '@lucide/svelte/icons/list-ordered';
	import QuoteIcon from '@lucide/svelte/icons/quote';
	import type { ChainedCommands, Editor } from '@tiptap/core';
	import type { Component } from 'svelte';

	interface Props {
		editor: Editor;
		/** Goes up whenever something in the editor changes, which Svelte can't see by itself. */
		revision: number;
		/** Names what it formats. */
		label: string;
		onlink: () => void;
		/** Without it, there is no button for images. */
		onimage?: () => void;
	}

	let { editor, revision, label, onlink, onimage }: Props = $props();

	interface Tool {
		label: string;
		Icon: Component;
		onclick: () => void;
		/** Undefined for buttons that don't turn anything on. */
		active?: boolean;
	}

	const groups = $derived.by((): Tool[][] => {
		void revision;
		const run = (command: (chain: ChainedCommands) => ChainedCommands) => () => {
			// Tiptap's own command waits for the next frame, and what is typed until then would be lost.
			editor.view.focus();
			command(editor.chain()).run();
		};
		const heading = (level: 2 | 3) => ({
			onclick: run((chain) => chain.toggleHeading({ level })),
			active: editor.isActive('heading', { level })
		});

		return [
			[
				{
					label: m.bold(),
					Icon: BoldIcon,
					onclick: run((chain) => chain.toggleBold()),
					active: editor.isActive('bold')
				},
				{
					label: m.italic(),
					Icon: ItalicIcon,
					onclick: run((chain) => chain.toggleItalic()),
					active: editor.isActive('italic')
				},
				{ label: m.link(), Icon: LinkIcon, onclick: onlink, active: editor.isActive('link') }
			],
			[
				{ label: m.heading(), Icon: Heading2Icon, ...heading(2) },
				{ label: m.subheading(), Icon: Heading3Icon, ...heading(3) }
			],
			[
				{
					label: m.bulleted_list(),
					Icon: ListIcon,
					onclick: run((chain) => chain.toggleBulletList()),
					active: editor.isActive('bulletList')
				},
				{
					label: m.numbered_list(),
					Icon: ListOrderedIcon,
					onclick: run((chain) => chain.toggleOrderedList()),
					active: editor.isActive('orderedList')
				},
				{
					label: m.quote(),
					Icon: QuoteIcon,
					onclick: run((chain) => chain.toggleBlockquote()),
					active: editor.isActive('blockquote')
				}
			],
			onimage ? [{ label: m.add_image(), Icon: ImageIcon, onclick: onimage }] : []
		].filter((group) => group.length);
	});

	/** The Tab key goes to one button. The arrow keys lead to the others. */
	let current = $state<string>(m.bold());

	function move(event: KeyboardEvent & { currentTarget: HTMLElement }) {
		const buttons = [...event.currentTarget.querySelectorAll('button')];
		const index = buttons.findIndex((button) => button === document.activeElement);
		const next = {
			ArrowLeft: buttons.at(index - 1),
			ArrowRight: buttons[(index + 1) % buttons.length],
			Home: buttons[0],
			End: buttons.at(-1)
		}[event.key];
		if (!next) return;
		event.preventDefault();
		next.focus();
	}
</script>

<div
	role="toolbar"
	tabindex="-1"
	aria-label={m.format_label({ label })}
	class="sticky top-30 z-10 flex flex-wrap items-center gap-1 rounded-field border bg-card p-1 cms-fill:top-0"
	onkeydown={move}
>
	{#each groups as tools, index (index)}
		{#if index}<Separator.Root orientation="vertical" class="mx-1 h-5! self-center!" />{/if}
		{#each tools as { label, Icon, onclick, active } (label)}
			<Button.Root
				variant="ghost"
				size="icon-sm"
				class="aria-pressed:bg-fill-strong"
				aria-label={label}
				title={label}
				aria-pressed={active}
				tabindex={current === label ? 0 : -1}
				onmousedown={(event: MouseEvent) => event.preventDefault()}
				onfocus={() => (current = label)}
				{onclick}
			>
				<Icon />
			</Button.Root>
		{/each}
	{/each}
</div>
