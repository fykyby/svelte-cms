import { untrack } from 'svelte';
import { prefersReducedMotion } from 'svelte/motion';

/**
 * Moves the form and the panel for SEO together: with the same curve, from the same moment, and both
 * by their layout. A transform can run ahead of it, and the space between them would change.
 */
function slide(element: HTMLElement, from: Keyframe, to: Keyframe): Animation | undefined {
	if (untrack(() => prefersReducedMotion.current)) return;
	const animation = element.animate([from, to], {
		duration: 500,
		easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
	});
	animation.startTime = document.timeline.currentTime;
	return animation;
}

/**
 * Slides the panel for SEO in from the edge of the screen, as far as the form next to it shrinks.
 * `AdminPage` cuts off what is outside, which would otherwise make the page scroll sideways.
 */
export function slideFromEdge(panel: HTMLElement): void {
	const distance = document.documentElement.clientWidth - panel.getBoundingClientRect().left;
	slide(panel, { left: `${distance}px` }, { left: 0 });
}

/**
 * Lets the form of an editor shrink and grow smoothly when the panel for SEO opens and closes, instead
 * of jumping to its new place. Call it while the component is created.
 */
export function makeRoomSmoothly(
	isOpen: () => boolean,
	getForm: () => HTMLElement | undefined
): void {
	let before: DOMRect | undefined;
	let animation: Animation | undefined;

	// Before the page changes. If the form is still moving, it goes on from where it is.
	$effect.pre(() => {
		isOpen();
		before = untrack(getForm)?.getBoundingClientRect();
	});

	$effect(() => {
		isOpen();
		const form = untrack(getForm);
		animation?.cancel();
		// On small screens the panel takes the place of the form, which has no width then.
		if (!form || !before?.width) return;
		const after = form.getBoundingClientRect();
		const left = before.left - after.left;
		const right = after.right - before.right;
		if (!after.width || (!left && !right)) return;
		// Margins instead of a transform, which would squeeze the text.
		animation = slide(
			form,
			{ marginLeft: `${left}px`, marginRight: `${right}px` },
			{ marginLeft: 0, marginRight: 0 }
		);
	});
}
