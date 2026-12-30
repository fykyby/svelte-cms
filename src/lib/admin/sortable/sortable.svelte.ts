import { tick } from 'svelte';
import { findTarget, type Box } from './order.js';

interface Drag {
	from: number;
	to: number;
	/** How far the item is from where it started, in pixels. */
	offset: number;
	/** How far the items it passes have to move to make room. */
	shift: number;
}

/** How close to the edge the pointer scrolls the list, at most a quarter of its height, and how fast. */
const EDGE = 96;
const SPEED = 12;

/**
 * Reorders a list by dragging, or with the arrow keys. Put `data-sortable-item` and
 * `style={sortable.style(index)}` on the items, which must be the only children of their parent, and
 * a `DragHandle` in each. The items only move in the page once they are dropped.
 */
export class Sortable {
	#drag = $state.raw<Drag>();
	#move: (from: number, to: number) => void;

	constructor(move: (from: number, to: number) => void) {
		this.#move = move;
	}

	isDragged(index: number): boolean {
		return this.#drag?.from === index;
	}

	style(index: number): string | undefined {
		if (!this.#drag) return;
		const { from, to, offset, shift } = this.#drag;

		if (index === from)
			return `position: relative; z-index: 10; transform: translateY(${offset}px)`;

		const by = index > from && index <= to ? -shift : index < from && index >= to ? shift : 0;
		return `transform: translateY(${by}px); transition: transform 200ms var(--ease-glass)`;
	}

	/** Moves an item one place, and keeps the focus on its handle. */
	async step(handle: HTMLElement, index: number, by: -1 | 1): Promise<void> {
		this.#move(index, index + by);
		await tick();
		handle.focus();
	}

	/** Follows the pointer until it is released. */
	start(event: PointerEvent & { currentTarget: HTMLElement }, from: number): void {
		const item = event.currentTarget.closest<HTMLElement>('[data-sortable-item]');
		const list = item?.parentElement;
		if (!item || !list || this.#drag || event.button !== 0) return;

		const boxes = Array.from(list.children, (child): Box => child.getBoundingClientRect());
		const [first, second] = boxes;
		const own = boxes[from];
		const last = boxes.at(-1);
		if (!first || !own || !last) return;

		const listTop = list.getBoundingClientRect().top;
		const gap = second ? second.top - first.bottom : 0;
		const scroller = findScroller(list);
		const startY = event.clientY;
		let y = startY;

		const update = () => {
			// The list itself moves when something scrolls.
			const moved = y - startY - (list.getBoundingClientRect().top - listTop);
			const offset = Math.min(Math.max(moved, first.top - own.top), last.bottom - own.bottom);

			this.#drag = {
				from,
				to: findTarget(boxes, from, offset),
				offset,
				shift: own.bottom - own.top + gap
			};
		};

		const scroll = () => {
			const { top, bottom } = visibleBox(scroller);
			const edge = Math.min(EDGE, (bottom - top) / 4);
			if (y < top + edge && y < startY) scroller.scrollBy(0, -SPEED);
			else if (y > bottom - edge && y > startY) scroller.scrollBy(0, SPEED);
			update();
			frame = requestAnimationFrame(scroll);
		};

		const end = async (drop: boolean) => {
			cancelAnimationFrame(frame);
			listeners.abort();
			const drag = this.#drag;
			this.#drag = undefined;

			const target = drop && drag ? boxes[drag.to] : own;
			if (!drag || !target) return;
			if (drop) this.#move(from, drag.to);

			// Slides from where it was released into its place.
			const place = drag.to > from && drop ? target.bottom - own.bottom : target.top - own.top;
			await tick();
			if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
			item.animate([{ transform: `translateY(${drag.offset - place}px)` }, { transform: 'none' }], {
				duration: 200,
				easing: 'ease-out'
			});
		};

		const listeners = new AbortController();
		const { signal } = listeners;
		const { pointerId } = event;
		const listen = (type: 'pointermove' | 'pointerup' | 'pointercancel', run: () => void) =>
			window.addEventListener(
				type,
				(event) => {
					if (event.pointerId !== pointerId) return;
					if (type !== 'pointercancel') y = event.clientY;
					run();
				},
				{ signal }
			);

		listen('pointermove', update);
		listen('pointerup', () => {
			update();
			void end(true);
		});
		listen('pointercancel', () => void end(false));
		window.addEventListener('keydown', (event) => event.key === 'Escape' && void end(false), {
			signal
		});

		update();
		let frame = requestAnimationFrame(scroll);
	}
}

/** The closest element around the list that scrolls, or else the page. */
function findScroller(list: HTMLElement): Element {
	for (let element = list.parentElement; element; element = element.parentElement) {
		const scrolls = /auto|scroll/.test(getComputedStyle(element).overflowY);
		if (scrolls && element.scrollHeight > element.clientHeight) return element;
	}
	return document.scrollingElement ?? document.documentElement;
}

/** The part of it that is in the window, as the pointer can't get to the rest. */
function visibleBox(scroller: Element): Box {
	if (scroller === document.scrollingElement) return { top: 0, bottom: innerHeight };
	const { top, bottom } = scroller.getBoundingClientRect();
	return { top: Math.max(top, 0), bottom: Math.min(bottom, innerHeight) };
}
