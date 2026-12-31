import { and, inArray, isNotNull, isNull, not, sql } from 'drizzle-orm';
import { findBlock, findCollection, type CmsConfig } from '../../core/config.js';
import { summarize } from '../../core/fields.js';
import { getLargestUrl, getShareUrl, SHARE_IMAGE, type CmsImage } from '../../core/media.js';
import type { PageMetadata, ShareImage } from '../../core/page-metadata.js';
import { describeSite, getOwnerId } from '../../core/site-identity.js';
import {
	describeTrail,
	writeStructuredData,
	type Crumb,
	type StructuredData,
	type StructuredDataContext
} from '../../core/structured-data.js';
import type { Database } from '../db/index.js';
import { pages } from '../db/schema.js';
import { findItemPages } from './item-pages.js';
import { getTemplates, matchItems } from './item-paths.js';
import type { MediaService } from './media.js';
import { selectsNotFoundPage, type PublishedPage } from './pages.js';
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
	origin: string
) {
	/** The full address of a path on the site, which can have a query. */
	const toUrl = (path: string): string => new URL(path, origin).href;

	return {
		toUrl,

		/** What the head of a live page has for search engines and shared links. */
		async describePage(page: PublishedPage): Promise<PageMetadata> {
			const [{ identity, logo, shareImage, verification }, trail] = await Promise.all([
				siteSettings.get(),
				findTrail(page)
			]);
			const files = await media.getFiles([logo, shareImage].filter((id) => id !== null));
			const logoImage = logo ? files.get(logo)?.image : undefined;
			const image = page.image ?? (shareImage ? files.get(shareImage)?.image : undefined);

			const site = { identity, url: toUrl('/'), locale: config.locale ?? 'en' };
			const canonical = toUrl(page.address);
			const context = { url: canonical, toUrl, owner: getOwnerId(site) };
			const crumbs = describeTrail(trail);

			return {
				canonical,
				siteName: identity.name,
				image: image && toShareImage(image),
				structuredData: writeStructuredData([
					...describeSite({ ...site, logo: logoImage && toUrl(getLargestUrl(logoImage)) }),
					...(crumbs ? [crumbs] : []),
					...describeContent(page, context)
				]),
				verification:
					page.address === '/'
						? [
								{ name: 'google-site-verification', content: verification.google },
								{ name: 'msvalidate.01', content: verification.bing }
							].filter(({ content }) => content)
						: []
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
						index: sql<boolean>`(${pages.published} -> 'index') is distinct from 'false'::jsonb`
					})
					.from(pages)
					.where(and(isNotNull(pages.published), not(selectsNotFoundPage(db))))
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
				const collection = name && index && findCollection(config, name);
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

	/** The live pages and items above a page, by its path, and the page itself. */
	async function findTrail({ address, title }: PublishedPage): Promise<Crumb[]> {
		const [path = '/'] = address.split('?');
		if (path === '/') return [];
		const segments = path.split('/').slice(1, -1);
		const above = [
			'/',
			...segments.map((_, index) => `/${segments.slice(0, index + 1).join('/')}`)
		];

		const [own, matches] = await Promise.all([
			db
				.select({ path: pages.path, title: sql<string>`${pages.published} ->> 'title'` })
				.from(pages)
				.where(
					and(
						inArray(pages.path, above),
						isNotNull(pages.published),
						isNull(pages.collection),
						not(selectsNotFoundPage(db))
					)
				),
			matchItems(db, config, above)
		]);
		const titles = new Map(
			matches
				.filter(({ asked, path }) => asked === path)
				.map(({ asked, collection, item }) => [
					asked,
					summarize(collection.fields, item.content?.data ?? {}) ?? item.slug
				])
		);
		// A page goes before an item at the same path.
		for (const { path, title } of own) titles.set(path, title);

		return [
			...above.flatMap((path) => {
				const title = titles.get(path);
				return title === undefined ? [] : [{ title, url: toUrl(path) }];
			}),
			{ title, url: toUrl(path) }
		];
	}
}
