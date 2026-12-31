/** Where a file, an item or a page is used, drafts included. */
export interface Usage {
	pages: string[];
	layouts: string[];
	/** Their names. Pages only save the id of a shared block, so they aren't listed for it. */
	sharedBlocks: string[];
	/** Items of collections, such as `Post “Hello”`. */
	items: string[];
	/** Whether it is the favicon. */
	siteSettings: boolean;
	/** Whether it is the logo of the site, or the image for shared links. */
	seoSettings: boolean;
}

/** An image can be on hundreds of pages. */
const MAX_PLACES = 5;

/** Names the places for a sentence, such as `the Post “Hello”, /about`. Empty if there are none. */
export function describeUsage({
	pages,
	layouts,
	sharedBlocks,
	items,
	siteSettings,
	seoSettings
}: Usage): string {
	const places = [
		...(siteSettings ? ['the site settings'] : []),
		...(seoSettings ? ['the SEO settings'] : []),
		...layouts.map((label) => `the ${label} layout`),
		...sharedBlocks.map((name) => `the shared block “${name}”`),
		...items.map((item) => `the ${item}`),
		...pages
	];
	const more = places.length - MAX_PLACES;
	return [...places.slice(0, MAX_PLACES), ...(more > 0 ? [`and ${more} more`] : [])].join(', ');
}
