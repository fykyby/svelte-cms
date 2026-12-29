import { Node } from '@tiptap/core';
import { mount, unmount, type ComponentProps } from 'svelte';
import { DROP_LINE_CLASS } from './image-drop.js';
import RichTextImage from './RichTextImage.svelte';

interface Options {
	/** The Svelte context of the editor, for the components inside it. */
	context: Map<unknown, unknown>;
	/**
	 * Lets someone choose an image, and calls back with its id. `current` is the one it takes the place
	 * of, or empty for a new one.
	 */
	onpick: (current: string, use: (id: string) => void) => void;
	/** Read whenever something depends on the images around one, as only the editor knows of changes. */
	revision: () => number;
}

/** An image from the media library, between paragraphs. Only its id and caption are saved. */
export const createImageNode = ({ context, onpick, revision }: Options) =>
	Node.create({
		name: 'image',
		group: 'block',
		atom: true,
		draggable: true,

		addAttributes() {
			return {
				id: {
					default: '',
					parseHTML: (element) => element.getAttribute('data-media-id'),
					renderHTML: ({ id }) => ({ 'data-media-id': id as string })
				},
				caption: {
					default: '',
					parseHTML: (element) => element.getAttribute('data-caption') ?? '',
					renderHTML: ({ caption }) => ({ 'data-caption': caption as string })
				}
			};
		},

		// What is copied. Images from other places aren't in the library, so they can't be pasted.
		parseHTML: () => [{ tag: 'figure[data-media-id]' }],
		renderHTML: ({ HTMLAttributes }) => ['figure', HTMLAttributes],

		addNodeView() {
			return ({ node, view, getPos }) => {
				const dom = document.createElement('div');
				dom.className = DROP_LINE_CLASS;

				function change(name: 'id' | 'caption', value: string) {
					const position = getPos();
					if (position === undefined) return;
					view.dispatch(view.state.tr.setNodeAttribute(position, name, value));
				}

				/** A new image next to this one, which makes a row if there isn't one yet. */
				function addBeside(id: string) {
					const position = getPos();
					if (position === undefined) return;
					const { doc, schema, tr } = view.state;
					const { image, imageRow } = schema.nodes;
					const current = doc.nodeAt(position);
					if (!image || !imageRow || !current) return;

					const added = image.create({ id });
					const inRow = doc.resolve(position).parent.type === imageRow;
					view.dispatch(
						inRow
							? tr.insert(position + 1, added)
							: tr.replaceWith(position, position + 1, imageRow.create(null, [current, added]))
					);
				}

				function countRow() {
					revision();
					const position = getPos();
					if (position === undefined) return 1;
					const { parent } = view.state.doc.resolve(position);
					return parent.type.name === 'imageRow' ? parent.childCount : 1;
				}

				function remove() {
					const position = getPos();
					if (position === undefined) return;
					view.dispatch(view.state.tr.delete(position, position + 1));
					view.focus();
				}

				const props: ComponentProps<typeof RichTextImage> = $state({
					id: node.attrs.id as string,
					caption: node.attrs.caption as string,
					selected: false,
					oncaption: (caption: string) => change('caption', caption),
					countRow,
					onbeside: () => onpick('', addBeside),
					onreplace: () => onpick(props.id as string, (id) => change('id', id)),
					onremove: remove
				});
				const component = mount(RichTextImage, { target: dom, props, context });

				return {
					dom,
					update(next) {
						if (next.type !== node.type) return false;
						props.id = next.attrs.id as string;
						props.caption = next.attrs.caption as string;
						return true;
					},
					selectNode: () => (props.selected = true),
					deselectNode: () => (props.selected = false),
					// Typing a caption and pressing its buttons isn't editing the text. An image can still be
					// dropped there.
					stopEvent: ({ target, type }) =>
						target instanceof Element &&
						!!target.closest('[data-image-controls]') &&
						!['dragenter', 'dragover', 'dragleave', 'drop'].includes(type),
					ignoreMutation: () => true,
					destroy: () => void unmount(component)
				};
			};
		}
	});
