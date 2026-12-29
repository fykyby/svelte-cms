# Plan

What to build, in order. The decisions behind it are in `CLAUDE.md`. Code here is a sketch, not a final API.

## Done

- [x] Working project setup: dev server, database, auth tables, tests, package build
- [x] Template demo code removed

## 1. Blocks, a layout and the catch-all route

Goal: a page stored in the database renders at its path. No admin yet, so the page is added by a script.

- [ ] Field types: `text`, `textarea`, `select`, `link`, `array`
- [ ] `defineBlock`, `defineLayout` and the `BlockProps` / `LayoutProps` types
- [ ] `defineConfig`, which checks that each component matches its fields
- [ ] Validate block data, fill in defaults and skip unknown block types
- [ ] Tables for pages and layout content, with draft and published content
- [ ] Set up the folders from "Code structure" in `CLAUDE.md`
- [ ] The app passes its database connection in, instead of the package reading `DATABASE_URL`
- [ ] Decide how the app gets the CMS tables: export the Drizzle schema or ship migrations
- [ ] Choose the validation library for remote function input and block data
- [ ] `createCms` and its `handle` hook, which give the package's remote functions the app's database and config on each request
- [ ] `getPage` query: finds a published page by path, or returns a 404
- [ ] `<CmsPage>` awaits `getPage` and renders the blocks inside the layout
- [ ] Check that the package's remote functions work in a separate app that installs it, not only in the showcase
- [ ] Package exports: one entry for definitions and components, one for server code
- [ ] Showcase app: hero and CTA blocks, a main layout, the catch-all route and a seed script
- [ ] Stop using the URL to pick the language, so `/pl` is free for a page (see Languages)
- [ ] Unit tests for fields and validation, an end-to-end test for a rendered page

```
src/cms/
  config.ts
  blocks/    hero.ts, Hero.svelte, cta.ts, Cta.svelte
  layouts/   main.ts, MainLayout.svelte
```

```ts
// src/cms/blocks/hero.ts
export const hero = defineBlock({
	label: 'Hero',
	fields: {
		title: text({ required: true }),
		description: textarea(),
		variant: select(['default', 'split']),
		buttons: array({ label: text(), href: link() })
	}
});

// src/cms/config.ts
export default defineConfig({
	blocks: [block(hero, Hero), block(cta, Cta)],
	layouts: [layout(main, MainLayout)]
});

// src/hooks.server.ts
const cms = createCms({ config, db });
export const handle = cms.handle;
```

```svelte
<!-- src/routes/[...path]/+page.svelte -->
<script lang="ts">
	import { CmsPage } from '@fykyby/svelte-cms';
	import config from '../../cms/config';

	let { params } = $props();
</script>

<CmsPage {config} path={params.path} />
```

The page needs no `load` function: `CmsPage` calls a remote query from the package. Each block on a page is stored as `{ id, type, data }`.

## 2. Admin panel

- [ ] Mount the admin at a URL the app chooses, separate from the site's own layout
- [ ] Login, and a way to create the first user
- [ ] Check the session in every admin remote function, and test that each one refuses signed-out users
- [ ] Page list: create, delete, set the path and layout
- [ ] Page editor: add, remove and reorder blocks, with forms generated from their fields
- [ ] Check that paths are unique and don't clash with the admin

## 3. Drafts and layouts

- [ ] Save a draft without changing the live page, then publish or unpublish it
- [ ] Preview a draft
- [ ] Edit layout content
- [ ] SEO fields: title, description, share image

## 4. Content

- [ ] Media library and an image field
- [ ] Rich text field
- [ ] Custom data types, such as blog posts

## Later

- Admin panel languages, using Paraglide
- Migrations for changed blocks. Until then, renaming a field or block type loses its content on the page. Storing a version number with each block would make migrations easier to add.
- Page templates: saved lists of blocks
- Blocks shared between pages
- Page history

## Languages

Languages are for the admin panel only. The template set up Paraglide to read the language from the URL, for the whole app: `/pl` currently shows the home page in Polish. That comes from the `url` strategy in `vite.config.ts`, `src/hooks.ts` and the hidden language links in `src/routes/+layout.svelte`.
