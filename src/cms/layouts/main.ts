import { array, defineLayout, link, text } from '#lib/index.ts';

const links = { label: text({ required: true }), href: link({ label: 'Link', required: true }) };

export const main = defineLayout({
	name: 'main',
	label: 'Main',
	fields: {
		siteName: text({ required: true }),
		menu: array(links),
		footerColumns: array({ title: text({ required: true }), links: array(links) }),
		copyright: text()
	},
	// The home page often has the site's name as its title, which would show it twice.
	title: (pageTitle, { siteName }) =>
		siteName && siteName !== pageTitle ? `${pageTitle} - ${siteName}` : pageTitle
});
