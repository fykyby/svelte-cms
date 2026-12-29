import { createCms, type CmsOptions } from '../src/lib/server/index.ts';
import config from '../src/cms/config.ts';

const paragraph = (text: string) => ({
	type: 'doc',
	content: [{ type: 'paragraph', content: [{ type: 'text', text }] }]
});

const posts = [
	['blocks', 'Blocks are page sections', 'Each block is a list of fields and a component.'],
	['layouts', 'Layouts are shared', 'The header and footer are written once for all pages.'],
	['drafts', 'Drafts stay private', 'Nothing goes live until someone publishes it.'],
	['redirects', 'Old links keep working', 'A redirect leads from the old path to the new one.'],
	['media', 'Images in every size', 'Uploads are converted to WebP in several widths.'],
	['shared-blocks', 'Write it once', 'A shared block is the same on every page that has it.'],
	['collections', 'One page for every post', 'A single page shows all posts, one at a time.']
].map(([slug = '', title = '', excerpt = ''], index) => ({
	slug,
	title,
	excerpt,
	category: index < 4 ? 'guides' : 'news',
	featured: index === 0 || index === 6,
	date: `2026-0${index + 1}-15`,
	body: paragraph(excerpt)
}));

/** Saves and publishes the example content. Replaces these pages if they already exist. */
export async function seed(options: Omit<CmsOptions, 'config'>): Promise<void> {
	const cms = createCms({ config, ...options });

	try {
		const { items, layouts, pages } = await cms.services();

		await layouts.saveDraft('main', {
			siteName: 'Svelte CMS',
			menu: [
				{ label: 'Home', href: '/' },
				{ label: 'Posts', href: '/posts' },
				{ label: 'About', href: '/about' }
			],
			footerColumns: [
				{
					title: 'Pages',
					links: [
						{ label: 'Home', href: '/' },
						{ label: 'About', href: '/about' }
					]
				}
			],
			copyright: 'Svelte CMS showcase'
		});
		await layouts.publish('main');

		const home = await pages.saveDraft('/', {
			title: 'Svelte CMS',
			description: 'A showcase of pages built from blocks with Svelte CMS.',
			layout: 'main',
			blocks: [
				{
					type: 'hero',
					data: {
						eyebrow: 'Showcase',
						title: 'Pages built from blocks',
						description: 'This page is stored in the database and rendered by the catch-all route.',
						buttons: [{ label: 'About this page', href: '/about' }]
					}
				},
				{
					type: 'cta',
					data: {
						title: 'Define your own blocks',
						description: 'A block is a list of typed fields and a Svelte component.',
						buttons: [{ label: 'Read more', href: '/about' }]
					}
				}
			]
		});
		await pages.publish(home);

		const about = await pages.saveDraft('/about', {
			title: 'About',
			layout: 'main',
			blocks: [
				{
					type: 'hero',
					data: {
						title: 'About the showcase',
						description: 'A second page that shares its header and footer with the first.',
						buttons: [{ label: 'Back home', href: '/' }]
					},
					settings: { spaceAbove: 'small', spaceBelow: 'small' }
				}
			]
		});
		await pages.publish(about);

		const postPage = await pages.saveDraft('/posts/[slug]', {
			title: 'Post',
			layout: 'main',
			collection: 'posts',
			blocks: [
				{
					type: 'hero',
					data: {},
					settings: { spaceAbove: 'small', spaceBelow: 'small' },
					connections: { title: 'title', description: 'excerpt', image: 'cover' }
				},
				{ type: 'article', data: {}, connections: { body: 'body' } },
				{
					type: 'cards',
					data: { title: 'Related posts' },
					connections: {
						cards: {
							collection: 'posts',
							fields: {
								title: { from: 'title' },
								image: { from: 'cover' },
								href: { from: 'url' },
								linkText: { value: 'Read more' }
							},
							filters: [{ field: 'category', is: 'same' }],
							excludeCurrent: true,
							orderBy: 'date',
							order: 'desc',
							limit: 3,
							singlePage: true
						}
					}
				},
				{
					type: 'cta',
					data: { title: 'More posts', buttons: [{ label: 'All posts', href: '/posts' }] }
				}
			]
		});
		await pages.publish(postPage);

		const postList = await pages.saveDraft('/posts', {
			title: 'Posts',
			layout: 'main',
			blocks: [
				{
					type: 'hero',
					data: {
						title: 'Posts',
						description: 'Filled from a collection, for visitors to search, filter and sort.'
					},
					settings: { spaceBelow: 'none' }
				},
				{
					type: 'cards',
					data: {},
					// Next to the hero, so that they look like one section.
					settings: { spaceAbove: 'small' },
					connections: {
						cards: {
							collection: 'posts',
							fields: {
								title: { from: 'title' },
								description: { from: 'excerpt' },
								category: { from: 'category', format: 'option' },
								date: { from: 'date', format: 'date-long' },
								image: { from: 'cover' },
								href: { from: 'url' }
							},
							visitors: {
								filters: ['category', 'featured'],
								sort: ['-date', 'date', 'title'],
								search: ['title', 'excerpt']
							},
							orderBy: 'date',
							order: 'desc',
							limit: 6
						}
					}
				}
			]
		});
		await pages.publish(postList);

		for (const { slug, ...data } of posts) {
			await items.publish(await items.putDraft('posts', slug, data));
		}

		// Never published, so visitors get a 404.
		await pages.saveDraft('/draft', {
			title: 'Draft',
			layout: 'main',
			blocks: [{ type: 'hero', data: { title: 'Not published yet' } }]
		});
	} finally {
		await cms.close();
	}
}
