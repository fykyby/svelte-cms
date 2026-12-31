/** What the head of a live page has for search engines and shared links, besides its title. */
export interface PageMetadata {
	/** The full address that search engines should list. */
	canonical: string;
	/** Empty until the site has a name. */
	siteName: string;
	image?: ShareImage;
	/** JSON-LD, ready to go in a `<script>`. */
	structuredData?: string;
	/** `<meta>` tags that show whose site it is. Only on the home page, where search engines look. */
	verification: { name: string; content: string }[];
}

export interface ShareImage {
	/** The full address. */
	url: string;
	alt: string;
	/** Missing for an image that isn't from the media library. */
	size?: { width: number; height: number };
}
