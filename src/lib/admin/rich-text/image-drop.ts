import type { Node as DocumentNode } from '@tiptap/pm/model';
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { MAX_ROW_IMAGES } from '../../core/rich-text.js';

/** Where a dragged image would go: next to an image, or above or below it or its row. */
interface Target {
	/** Of that image or row. */
	position: number;
	/** `none` is over the dragged image itself, which stays where it is. */
	side: 'left' | 'right' | 'top' | 'bottom' | 'none';
}

/** How much of the height, at the top and at the bottom, is for dropping an image above or below. */
const EDGE = 0.15;

/** For the elements of images and rows: a line on the side where an image would be dropped. */
export const DROP_LINE_CLASS = [
	'relative before:absolute before:z-10 before:hidden before:rounded-control before:bg-primary',
	'data-drop-side:before:block',
	'data-[drop-side=left]:before:inset-y-0 data-[drop-side=left]:before:-left-2',
	'data-[drop-side=left]:before:w-1',
	'data-[drop-side=right]:before:inset-y-0 data-[drop-side=right]:before:-right-2',
	'data-[drop-side=right]:before:w-1',
	'data-[drop-side=top]:before:inset-x-0 data-[drop-side=top]:before:-top-2',
	'data-[drop-side=top]:before:h-1',
	'data-[drop-side=bottom]:before:inset-x-0 data-[drop-side=bottom]:before:-bottom-2',
	'data-[drop-side=bottom]:before:h-1'
].join(' ');

const key = new PluginKey<Target | undefined>('imageDrop');

/** Puts images that are dropped on the side of another one next to it. */
export const createImageDrop = () =>
	new Plugin<Target | undefined>({
		key,
		state: {
			init: () => undefined,
			apply(tr, current) {
				const change = tr.getMeta(key) as { target?: Target } | undefined;
				if (change) return change.target;
				return tr.docChanged ? undefined : current;
			}
		},
		props: {
			decorations(state) {
				const target = key.getState(state);
				const node = target && state.doc.nodeAt(target.position);
				if (!node) return;
				const { position, side } = target;
				return DecorationSet.create(state.doc, [
					Decoration.node(position, position + node.nodeSize, { 'data-drop-side': side })
				]);
			},
			handleDOMEvents: {
				dragstart: (view, { target }) => selectGrabbed(view, target),
				dragover(view, event) {
					const image = getDraggedImage(view);
					point(view, image && findTarget(view, event));
				},
				dragleave(view, event) {
					const { relatedTarget } = event;
					if (!(relatedTarget instanceof Node && view.dom.contains(relatedTarget))) point(view);
				},
				dragend: (view) => point(view),
				drop: (view) => point(view)
			},
			handleDrop(view, event, _, moved) {
				const image = getDraggedImage(view);
				const target = image && findTarget(view, event);
				if (!image || !target) return false;

				drop(view, image, target, !!moved);
				return true;
			}
		}
	});

/**
 * ProseMirror drags what is selected if the mouse is close to it, which can be the image next to the one
 * that was grabbed.
 */
function selectGrabbed(view: EditorView, target: EventTarget | null): void {
	if (!(target instanceof Node)) return;
	const { doc, selection, tr } = view.state;
	doc.descendants((node, position) => {
		if (node.type.name !== 'image' || !view.nodeDOM(position)?.contains(target)) return;
		// Selected text with images in it is dragged as a whole.
		if (selection.from <= position && selection.to > position) return;
		view.dispatch(tr.setSelection(NodeSelection.create(doc, position)));
	});
}

/** The image that is being dragged, if it is one from this editor and nothing else. */
function getDraggedImage(view: EditorView): DocumentNode | undefined {
	const content = view.dragging?.slice.content;
	const node = content?.childCount === 1 ? content.firstChild : undefined;
	return node?.type.name === 'image' ? node : undefined;
}

/** Where the dragged image is now. Undefined if it isn't moved, or was already removed. */
function getSource({ dragging, state }: EditorView): number | undefined {
	// Has the image even if the selection changed, but isn't in ProseMirror's types.
	const { node } = dragging as { node?: NodeSelection };
	const selection = node ?? state.selection;
	return selection instanceof NodeSelection ? selection.from : undefined;
}

function point(view: EditorView, target?: Target): void {
	const current = key.getState(view.state);
	if (current?.position === target?.position && current?.side === target?.side) return;
	view.dispatch(view.state.tr.setMeta(key, { target }));
}

/** Undefined if it isn't over an image or a row, where the editor's own way of dropping is right. */
function findTarget(view: EditorView, { target, clientX, clientY }: DragEvent): Target | undefined {
	if (!(target instanceof Node)) return;
	const { doc } = view.state;
	let found: Target | undefined;

	const isOver = (position: number) => !!view.nodeDOM(position)?.contains(target);
	const getBox = (position: number) =>
		(view.nodeDOM(position) as HTMLElement).getBoundingClientRect();

	const source = getSource(view);
	/** Above or below, if it is that close to the edge. */
	const findEdge = (position: number, edge: number): Target | undefined => {
		const { top, height } = getBox(position);
		const part = (clientY - top) / height;
		if (part < edge) return { position, side: 'top' };
		return part >= 1 - edge ? { position, side: 'bottom' } : undefined;
	};
	const findSide = (position: number): Target => {
		if (position === source) return { position, side: 'none' };
		const { left, width } = getBox(position);
		return { position, side: clientX < left + width / 2 ? 'left' : 'right' };
	};

	doc.descendants((node, position) => {
		if (found) return false;

		if (node.type.name === 'image' && isOver(position)) {
			found = (position !== source && findEdge(position, EDGE)) || findSide(position);
			return false;
		}

		if (node.type.name !== 'imageRow') return true;
		if (!isOver(position)) return false;

		const isInside = source !== undefined && source > position && source < position + node.nodeSize;
		const isFull = node.childCount >= MAX_ROW_IMAGES && !isInside;
		found = findEdge(position, isFull ? 0.5 : EDGE);
		if (found) return false;

		// The closest one, as it can also be between two of them.
		const distances = [...node.children].map((_, index) => {
			const box = getBox(position + 1 + index);
			const x = clientX - (box.left + box.width / 2);
			const y = Math.max(box.top - clientY, clientY - box.bottom, 0);
			return Math.hypot(x, y);
		});
		found = findSide(position + 1 + distances.indexOf(Math.min(...distances)));
		return false;
	});

	return found;
}

function drop(
	view: EditorView,
	image: DocumentNode,
	{ position, side }: Target,
	moved: boolean
): void {
	const { doc, schema, tr } = view.state;
	const { imageRow } = schema.nodes;
	const current = doc.nodeAt(position);
	const source = moved ? getSource(view) : undefined;
	if (!imageRow || !current || side === 'none') return;

	const isBefore = side === 'left' || side === 'top';
	const isBeside = side === 'left' || side === 'right';
	if (!isBeside || doc.resolve(position).parent.type === imageRow) {
		tr.insert(isBefore ? position : position + current.nodeSize, image);
	} else {
		const images = isBefore ? [image, current] : [current, image];
		tr.replaceWith(position, position + 1, imageRow.create(null, images));
	}

	// Also removes a quote that has nothing else in it.
	if (source !== undefined) {
		tr.deleteRange(tr.mapping.map(source, 1), tr.mapping.map(source + 1, -1));
	}
	view.dispatch(tr.setMeta('uiEvent', 'drop'));
	view.focus();
}
