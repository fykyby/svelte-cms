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
	}
});
