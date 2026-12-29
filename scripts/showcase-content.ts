import { createCms, type CmsOptions } from '../src/lib/server/index.ts';
import config from '../src/cms/config.ts';

/** Saves and publishes the example content. Replaces these pages if they already exist. */
export async function seed(options: Omit<CmsOptions, 'config'>): Promise<void> {
	const cms = createCms({ config, ...options });

	try {
		const { layouts, pages } = await cms.services();

		await layouts.saveDraft('main', {
			siteName: 'Svelte CMS',
			menu: [
				{ label: 'Home', href: '/' },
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
						spacing: 'compact',
						buttons: [{ label: 'Back home', href: '/' }]
					}
				}
			]
		});
		await pages.publish(about);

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
