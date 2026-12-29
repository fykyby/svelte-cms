import { Node } from '@tiptap/core';
import { Fragment, type Node as DocumentNode } from '@tiptap/pm/model';
import { Plugin } from '@tiptap/pm/state';
import { splitRow } from '../../core/rich-text.js';
import { createImageDrop, DROP_LINE_CLASS } from './image-drop.js';

/** Images next to each other. An image makes one with its button to add another beside it. */
export const ImageRow = Node.create({
	name: 'imageRow',
	group: 'block',
	// Not `image{2,3}`: removing one from a row of two would put an empty image in its place.
	content: 'image+',
	selectable: false,

	parseHTML: () => [{ tag: 'div[data-image-row]' }],
	renderHTML: () => [
		'div',
		{
			'data-image-row': '',
			class: `mb-5 flex flex-wrap gap-3 *:min-w-40 *:flex-1 [&_figure]:m-0 [&_[data-image-area]]:h-40 ${DROP_LINE_CLASS}`
		},
		0
	],

	/** Images can also be removed with the keyboard, or dragged in and out. */
	addProseMirrorPlugins: () => [
		createImageDrop(),
		new Plugin({
			appendTransaction(transactions, _, { doc, schema, tr }) {
				if (!transactions.some(({ docChanged }) => docChanged)) return;

				const rows: { position: number; row: DocumentNode }[] = [];
				doc.descendants((node, position) => {
					if (node.type === schema.nodes.imageRow) rows.push({ position, row: node });
				});

				// From the end, so that the positions of the others stay right.
				for (const { position, row } of rows.reverse()) {
					const parts = splitRow([...row.children]);
					if (parts.length === 1 && row.childCount > 1) continue;
					const blocks = parts.flatMap((images) =>
						images.length > 1 ? [row.type.create(null, images)] : images
					);
					tr.replaceWith(position, position + row.nodeSize, Fragment.from(blocks));
				}
				return tr.docChanged ? tr : undefined;
			}
		})
	]
});
