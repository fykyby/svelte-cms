import { and, isNotNull, not, sql } from 'drizzle-orm';
import { findBlock, findPublicCollection, type CmsConfig } from '../../core/config.js';
import { getLargestUrl, getShareUrl, SHARE_IMAGE, type CmsImage } from '../../core/media.js';
import type { PageMetadata, ShareImage } from '../../core/page-metadata.js';
import { describeLocations, showLocations, type Location } from '../../core/locations.js';
import type { SiteSettings, SiteVerification } from '../../core/site-settings.js';
import { describeSite, getOwnerId } from '../../core/site-identity.js';
import {
	describeTrail,
	writeStructuredData,
	type StructuredData,
	type StructuredDataContext
} from '../../core/structured-data.js';
import type { Database } from '../db/index.js';
import { pages } from '../db/schema.js';
import { findItemPages } from './item-pages.js';
import { getTemplates } from './item-paths.js';
import type { MediaService } from './media.js';
import { selectsErrorPage, type PublishedPage } from './pages.js';
import type { SearchConnectionService } from './search-connection.js';
import type { SiteSettingsService } from './site-settings.js';

export type SearchEngineService = ReturnType<typeof createSearchEngineService>;

/** What the format of a sitemap allows. */
const MAX_ENTRIES = 50_000;

export interface SitemapEntry {
	/** The full address. */
	url: string;
	/** When what visitors see last changed, if that is known. */
	changedAt: Date | null;
}

export function createSearchEngineService(
	db: Database,
	config: CmsConfig,
	media: Pick<MediaService, 'getFiles'>,
	siteSettings: Pick<SiteSettingsService, 'get'>,
	searchConnection: Pick<SearchConnectionService, 'getTagCode'>,
	origin: string
) {
	/** The full address of a path on the site, which can have a query. */
	const toUrl = (path: string): string => new URL(path, origin).href;

	const readLocations = ({ identity, locations }: Pick<SiteSettings, 'identity' | 'locations'>) =>
		showLocations(locations, { name: identity.name, locale: config.locale ?? 'en' });

	/** Each Google account has a code of its own: that of an admin, and that of the service account. */
	async function describeVerification({ google, bing }: SiteVerification) {
		const codes = new Set([google, await searchConnection.getTagCode()]);
		return [
			...[...codes].map((content) => ({ name: 'google-site-verification', content })),
			{ name: 'msvalidate.01', content: bing }
		].flatMap(({ name, content }) => (content ? [{ name, content }] : []));
	}

	return {
		toUrl,

		/** Where customers can come. None during maintenance, when no content of the site is sent. */
		async getLocations(): Promise<Location[]> {
			const settings = await siteSettings.get();
			return settings.maintenance.enabled ? [] : readLocations(settings);
		},

		/** What the head of a live page has for search engines and shared links. */
		async describePage(page: PublishedPage): Promise<PageMetadata> {
			const settings = await siteSettings.get();
			const { identity, logo, shareImage, verification } = settings;
			const files = await media.getFiles([logo, shareImage].filter((id) => id !== null));
			const logoImage = logo ? files.get(logo)?.image : undefined;
			const image = page.image ?? (shareImage ? files.get(shareImage)?.image : undefined);

			const site = {
				identity,
				url: toUrl('/'),
				locale: config.locale ?? 'en',
				logo: logoImage && toUrl(getLargestUrl(logoImage))
			};
			const canonical = toUrl(page.address);
			const context = { url: canonical, toUrl, owner: getOwnerId(site) };
			const crumbs = describeTrail(
				page.breadcrumbs.map(({ title, href }) => ({ title, url: toUrl(href) }))
			);

			return {
				canonical,
				siteName: identity.name,
				image: image && toShareImage(image),
				structuredData: writeStructuredData([
					...describeSite(site),
					// Once is enough, and visitors look for them from there.
					...(page.address === '/' ? describeLocations(readLocations(settings), site) : []),
					...(crumbs ? [crumbs] : []),
					...describeContent(page, context)
				]),
				verification: page.address === '/' ? await describeVerification(verification) : []
			};
		},

		/**
		 * Every address that search engines can list: live pages and items that aren't hidden from them.
		 * It doesn't look at the setting for the whole site.
		 */
		async getSitemap(): Promise<SitemapEntry[]> {
			const [found, templates] = await Promise.all([
				db
					.select({
						path: pages.path,
						collection: pages.collection,
						changedAt: pages.publishedAt,
						// They can't open what visitors have to log in for either.
						index: sql<boolean>`(${pages.published} -> 'index') is distinct from 'false'::jsonb
							and (${pages.published} -> 'loginRequired') is distinct from 'true'::jsonb`
					})
					.from(pages)
					.where(and(isNotNull(pages.published), not(selectsErrorPage(db))))
					.orderBy(pages.path),
				getTemplates(db)
			]);

			const own = found.filter(({ collection }) => !collection);
			// A page goes before an item at the same path, even if it is hidden itself.
			const taken = new Set(own.map(({ path }) => path));
			const entries = new Map(
				own.filter(({ index }) => index).map(({ path, changedAt }) => [path, changedAt])
			);

			for (const { collection: name, index } of found) {
				const collection = name && index && findPublicCollection(config, name);
				if (!collection) continue;
				const found = findItemPages(db, config, media, collection, templates);
				for await (const { item, changedAt, head, failed } of found) {
					if (entries.size >= MAX_ENTRIES) break;
					const { url: path } = item;
					const isListed = head?.index !== false && !failed;
					if (path !== undefined && isListed && !taken.has(path)) entries.set(path, changedAt);
				}
			}

			return [...entries]
				.slice(0, MAX_ENTRIES)
				.map(([path, changedAt]) => ({ url: toUrl(path), changedAt }));
		}
	};

	function toShareImage(image: CmsImage): ShareImage {
		const src = getShareUrl(image);
		const { width, height } = SHARE_IMAGE;
		return {
			url: toUrl(src),
			alt: image.alt,
			...(src === image.src ? {} : { size: { width, height } })
		};
	}

	/** What the app's code says about the item and the blocks of a page. */
	function describeContent(
		{ item, blocks }: PublishedPage,
		context: StructuredDataContext
	): StructuredData[] {
		// Once in the config, the exact types of the content are no longer known.
		type Describe = (
			content: Record<string, unknown>,
			context: StructuredDataContext
		) => StructuredData | undefined;
		const parts = [
			...(item ? [{ definition: item.collection, content: item.shown }] : []),
			...blocks.flatMap(({ type, data }) => {
				const definition = findBlock(config, type)?.definition;
				return definition ? [{ definition, content: data }] : [];
			})
		];
		return parts.flatMap(({ definition, content }) => {
			try {
				return (definition.structuredData as Describe | undefined)?.(content, context) ?? [];
			} catch (error) {
				// Visitors don't see it, so the page still works without.
				console.error(`CMS: \`structuredData\` of "${definition.name}" failed`, error);
				return [];
			}
		});
	}
}
