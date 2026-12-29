/** Where images in a row stop being below each other, in pixels. `RichText` has the same in its CSS. */
const ROW_BREAKPOINT = 640;

interface Options {
	/** How wide the text gets, in pixels. Undefined if it is as wide as the window. */
	width: number | undefined;
	/** How much of the row an image takes, from 0 to 1. Undefined if it isn't in one. */
	share?: number;
}

/** The `sizes` of an image, for the browser to choose a file that is large enough, but not more. */
export function describeSizes({ width, share }: Options): string {
	if (share === undefined) return width ? `(min-width: ${width}px) ${width}px, 100vw` : '100vw';

	const percent = Math.ceil(share * 100);
	return [
		...(width
			? [`(min-width: ${Math.max(width, ROW_BREAKPOINT)}px) ${Math.ceil(width * share)}px`]
			: []),
		`(min-width: ${ROW_BREAKPOINT}px) ${percent}vw`,
		'100vw'
	].join(', ');
}

/** How much of the row each image takes, so that all of them are equally high. */
export function shareRow(images: { width: number; height: number }[]): number[] {
	const ratios = images.map(({ width, height }) => width / height);
	const total = ratios.reduce((sum, ratio) => sum + ratio, 0);
	return ratios.map((ratio) => ratio / total);
}
