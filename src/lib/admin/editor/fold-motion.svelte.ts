/**
 * Keeps what can be folded from moving when the page loads: the kit animates the content whenever it
 * is added. Create it with whether it starts open. Pass `complete` to `Collapsible.Root` as
 * `onOpenChangeComplete`, and `class` to `Collapsible.Content`.
 */
export class FoldMotion {
	#animated = $state(false);

	constructor(open: boolean) {
		this.#animated = !open;
	}

	/** Only turned on once the content is gone, as it would otherwise move in while it folds. */
	readonly complete = (open: boolean): void => {
		if (!open) this.#animated = true;
	};

	get class(): string | undefined {
		return this.#animated ? undefined : 'animate-none';
	}
}
