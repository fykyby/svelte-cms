export interface Box {
	top: number;
	bottom: number;
}

/** Moves an item to another place in its list. */
export function moveItem(items: unknown[], from: number, to: number): void {
	if (from === to || to < 0 || to >= items.length) return;
	items.splice(to, 0, ...items.splice(from, 1));
}

/** Where an item ends up when it is dragged by `offset`: past every item whose middle it crosses. */
export function findTarget(boxes: Box[], from: number, offset: number): number {
	const dragged = boxes[from];
	if (!dragged) return from;

	const middle = ({ top, bottom }: Box) => (top + bottom) / 2;
	const before = boxes.slice(0, from).filter((box) => dragged.top + offset < middle(box));
	const after = boxes.slice(from + 1).filter((box) => dragged.bottom + offset > middle(box));

	return from - before.length + after.length;
}
