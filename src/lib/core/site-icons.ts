interface SiteIconKind {
	/** Pixels on each side. */
	size: number;
	rel: 'icon' | 'apple-touch-icon';
}

/** The icons that are made from the favicon: for browser tabs, Android and search engines, and iOS. */
export const SITE_ICONS: readonly SiteIconKind[] = [
	{ size: 32, rel: 'icon' },
	{ size: 192, rel: 'icon' },
	{ size: 180, rel: 'apple-touch-icon' }
];

/** The attributes of a `<link>` to an icon. */
export interface SiteIcon {
	rel: SiteIconKind['rel'];
	sizes: string;
	href: string;
}
