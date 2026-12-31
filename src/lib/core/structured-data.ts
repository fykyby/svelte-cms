/** What a page or a part of it is, for search engines, with the names from schema.org. */
export interface StructuredData {
	/** Such as `Article`. */
	'@type': string | string[];
	/** Dates can be a `Date`. What is undefined is left out. */
	[property: string]: unknown;
}

/** What helps to describe a page, besides its content. */
export interface StructuredDataContext {
	/** The full address of the page. */
	url: string;
	/** Makes a full address out of one on the site, such as the `src` of an image. */
	toUrl: (path: string) => string;
	/** Refers to who runs the site, such as for `publisher`. Undefined until the site has a name. */
	owner: { '@id': string } | undefined;
}

/** A step of the way to a page. */
export interface Crumb {
	title: string;
	/** The full address. */
	url: string;
}

/** The way from the home page to this one. Nothing if there is no page above it. */
export function describeTrail(trail: Crumb[]): StructuredData | undefined {
	if (trail.length < 2) return;
	return {
		'@type': 'BreadcrumbList',
		itemListElement: trail.map(({ title, url }, index) => ({
			'@type': 'ListItem',
			position: index + 1,
			name: title,
			item: url
		}))
	};
}

/**
 * Writes JSON-LD that can go in a `<script>`. Nothing in it can end the script, whatever editors
 * typed. Undefined if there is nothing to say.
 */
export function writeStructuredData(data: StructuredData[]): string | undefined {
	if (!data.length) return;
	return JSON.stringify({ '@context': 'https://schema.org', '@graph': data }).replaceAll(
		'<',
		'\\u003c'
	);
}
