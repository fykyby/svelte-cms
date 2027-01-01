import { createCms, type CmsOptions } from '../src/lib/server/index.ts';
import config from '../src/cms/config.ts';

const paragraph = (text: string) => ({
	type: 'doc',
	content: [{ type: 'paragraph', content: [{ type: 'text', text }] }]
});

const categories = [
	['guides', 'Guides', 'How the parts of a site work together.'],
	['news', 'News', 'What was added lately.']
].map(([slug = '', name = '', description = '']) => ({ slug, name, description }));

const tags = [
	['editing', 'Editing'],
	['structure', 'Structure'],
	['visitors', 'Visitors']
].map(([slug = '', name = '']) => ({ slug, name }));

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
	tags: [
		['structure', 'editing'],
		['structure'],
		['editing'],
		['visitors'],
		['visitors', 'editing'],
		['editing'],
		['structure', 'visitors']
	][index],
	category: index < 4 ? 'guides' : 'news',
	featured: index === 0 || index === 6,
	date: `2026-0${index + 1}-15`,
	body: paragraph(excerpt)
}));

const lessons = [
	['first-page', 'Make your first page', 'writing'],
	['nesting', 'Nest your pages', 'structure']
].map(([slug = '', title = '', topic = '']) => ({
	slug,
	title,
	topic,
	body: paragraph('The address of a lesson has its topic, and the section of that topic.')
}));

/** The pages of the forms for an account. `createCms` says where they are, for the links in emails. */
const accountPages = [
	['/login', 'log in', 'Log in'],
	['/sign-up', 'sign up', 'Create an account'],
	['/reset-password', 'reset password', 'Reset your password'],
	['/account', 'your account', 'Your account']
].map(([path = '', form = '', title = '']) => ({
	path,
	title,
	loginRequired: path === '/account',
	data: { form, title }
}));

/** Saves and publishes the example content. Replaces these pages if they already exist. */
export async function seed(options: Omit<CmsOptions, 'config'>): Promise<void> {
	const cms = createCms({ config, ...options });

	try {
		const { items, layouts, pages, siteSettings } = await cms.services();

		await layouts.saveDraft('main', {
			siteName: 'Svelte CMS',
			menu: [
				{ label: 'Home', href: '/' },
				{ label: 'Posts', href: '/posts' },
				{ label: 'Contact', href: '/get-in-touch' },
				{ label: 'Members', href: '/members' },
				{ label: 'About', href: '/about' }
			],
			footerColumns: [
				{
					title: 'Pages',
					links: [
						{ label: 'Home', href: '/' },
						{ label: 'Posts', href: '/posts' },
						{ label: 'Contact', href: '/get-in-touch' },
						{ label: 'About', href: '/about' }
					]
				},
				{
					title: 'Collections',
					links: [
						{ label: 'A post', href: '/posts/blocks' },
						{ label: 'A category', href: '/categories/guides' },
						{ label: 'A lesson', href: '/lessons/basics/writing/first-page' }
					]
				},
				{
					title: 'Account',
					links: [
						{ label: 'Log in', href: '/login' },
						{ label: 'Create an account', href: '/sign-up' },
						{ label: 'Reset your password', href: '/reset-password' },
						{ label: 'Your account', href: '/account' },
						{ label: 'Members only', href: '/members' }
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
						buttons: [
							{ label: 'Read the posts', href: '/posts' },
							{ label: 'About this page', href: '/about' }
						]
					}
				},
				{
					type: 'cta',
					data: {
						title: 'Try it as a visitor',
						description: 'Send a message, create an account and open the page for members.',
						buttons: [
							{ label: 'Send a message', href: '/get-in-touch' },
							{ label: 'Create your account', href: '/sign-up' },
							{ label: 'Open the members page', href: '/members' }
						]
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

		const contact = await pages.saveDraft('/get-in-touch', {
			title: 'Contact',
			description: 'Send a message with a form that the showcase defines in code.',
			layout: 'main',
			blocks: [
				{
					type: 'contact',
					data: {
						title: 'Say hello',
						description: 'Messages are saved in a private collection of the CMS.',
						thanks: 'Thank you. We will get back to you soon.'
					}
				}
			]
		});
		await pages.publish(contact);

		for (const { path, title, loginRequired, data } of accountPages) {
			const id = await pages.saveDraft(path, {
				title,
				index: false,
				loginRequired,
				layout: 'main',
				blocks: [{ type: 'account', data }]
			});
			await pages.publish(id);
		}

		const members = await pages.saveDraft('/members', {
			title: 'Members',
			loginRequired: true,
			layout: 'main',
			blocks: [
				{
					type: 'hero',
					data: {
						title: 'Only for members',
						description: 'Everyone else has to log in to see this page.',
						buttons: [{ label: 'Your account', href: '/account' }]
					}
				}
			]
		});
		await pages.publish(members);

		const notFound = await pages.saveDraft('/404', {
			title: 'Page not found',
			layout: 'main',
			blocks: [
				{
					type: 'hero',
					data: {
						title: 'Nothing lives here',
						description: 'The page may have moved, or the address has a typo.',
						buttons: [{ label: 'Back home', href: '/' }]
					}
				}
			]
		});
		await pages.publish(notFound);
		await siteSettings.setNotFoundPage(notFound);

		const error = await pages.saveDraft('/error', {
			title: 'Something went wrong',
			layout: 'main',
			blocks: [
				{
					type: 'hero',
					data: {
						title: 'That was our fault',
						description: 'Something went wrong on our side. Please try again in a moment.',
						buttons: [{ label: 'Back home', href: '/' }]
					}
				}
			]
		});
		await pages.publish(error);
		await siteSettings.setErrorPage(error);

		const postPage = await pages.saveDraft('/posts/[slug]', {
			title: 'Post',
			layout: 'main',
			collection: 'posts',
			blocks: [
				{
					type: 'hero',
					data: {},
					settings: { spaceAbove: 'small', spaceBelow: 'small' },
					connections: {
						eyebrow: 'category.name',
						title: 'title',
						description: 'excerpt',
						image: 'cover'
					}
				},
				{ type: 'article', data: {}, connections: { body: 'body' } },
				{ type: 'readNext', data: { title: 'Read next' } },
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
								category: { from: 'category.name' },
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

		const categoryPage = await pages.saveDraft('/categories/[slug]', {
			title: 'Category',
			layout: 'main',
			collection: 'categories',
			blocks: [
				{
					type: 'hero',
					data: { eyebrow: 'Category' },
					settings: { spaceBelow: 'none' },
					connections: { title: 'name', description: 'description' }
				},
				{
					type: 'cards',
					data: {},
					settings: { spaceAbove: 'small' },
					connections: {
						cards: {
							collection: 'posts',
							fields: {
								title: { from: 'title' },
								description: { from: 'excerpt' },
								date: { from: 'date', format: 'date-long' },
								image: { from: 'cover' },
								href: { from: 'url' }
							},
							filters: [{ field: 'category', is: 'current' }],
							orderBy: 'date',
							order: 'desc',
							limit: 6
						}
					}
				}
			]
		});
		await pages.publish(categoryPage);

		const lessonPage = await pages.saveDraft('/lessons/[topic.section]/[topic]/[slug]', {
			title: 'Lesson',
			layout: 'main',
			collection: 'lessons',
			blocks: [
				{
					type: 'hero',
					data: {},
					settings: { spaceAbove: 'small', spaceBelow: 'small' },
					connections: { eyebrow: 'topic.name', title: 'title' }
				},
				{ type: 'article', data: {}, connections: { body: 'body' } }
			]
		});
		await pages.publish(lessonPage);

		/** Publishes items, and returns their ids by their slug. */
		const publishItems = async (
			collection: string,
			contents: ({ slug: string } & Record<string, unknown>)[]
		) => {
			const ids = new Map<string, string>();
			for (const { slug, ...data } of contents) {
				const id = await items.putDraft(collection, slug, data);
				await items.publish(id);
				ids.set(slug, id);
			}
			return ids;
		};
		const categoryIds = await publishItems('categories', categories);
		const tagIds = await publishItems('tags', tags);
		const postContents = posts.map(({ category, tags = [], ...post }) => ({
			...post,
			category: categoryIds.get(category),
			tags: tags.map((slug) => tagIds.get(slug))
		}));
		const postIds = await publishItems('posts', postContents);
		// They point to each other, so all of them have to be there first.
		const next: Record<string, string[]> = {
			layouts: ['shared-blocks'],
			'shared-blocks': ['layouts']
		};
		await publishItems(
			'posts',
			postContents.map((post) => ({
				...post,
				next: next[post.slug]?.map((slug) => postIds.get(slug))
			}))
		);
		await publishItems('series', [
			{
				slug: 'first-steps',
				name: 'First steps',
				posts: ['blocks', 'layouts', 'drafts'].map((slug) => postIds.get(slug))
			}
		]);

		const sectionIds = await publishItems('sections', [
			{ slug: 'basics', name: 'Basics' },
			{ slug: 'advanced', name: 'Advanced' }
		]);
		const topicIds = await publishItems('topics', [
			{ slug: 'writing', name: 'Writing texts', section: sectionIds.get('basics') },
			{ slug: 'structure', name: 'Structure of a site', section: sectionIds.get('advanced') }
		]);
		await publishItems(
			'lessons',
			lessons.map(({ topic, ...lesson }) => ({ ...lesson, topic: topicIds.get(topic) }))
		);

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
