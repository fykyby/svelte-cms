# Plan

What to build, in order. The decisions behind it are in `CLAUDE.md`.

## Done

- [x] Working project setup: dev server, database, auth tables, tests, package build
- [x] Template demo code removed
- [x] Step 1: blocks, a layout and the catch-all route. `src/cms` and `src/routes/[...path]` show how an app uses it.
- [x] Admin route at `/_/admin`, with sign-up for the first admin, login and logout
- [x] Admin sidebar and page list: create, delete, publish, and set the title, path and layout
- [x] Page editor at `/_/admin/pages/<id>`: add, remove, drag and edit blocks, save, publish and unpublish
- [x] Layout editor at `/_/admin/layouts/<name>`: edit, save and publish the header and footer
- [x] Redirects at `/_/admin/redirects`, offered when the path of a live page changes
- [x] Media library at `/_/admin/media` with local or S3 storage, for any type of file, with `image()` and `file()` fields

## 2. Admin panel

- [ ] Check that paths don't clash with the app's own routes. Paths starting with `/_` are already refused.

## 3. Drafts and layouts

- [ ] Preview a draft
- [ ] SEO: share image
- [ ] Warn when a page was changed in another tab. The last one to save wins for now.

## 4. Content

- [ ] Media: crop or focal point, SVG logos
- [ ] Rich text field
- [ ] Custom data types, such as blog posts

## Later

- More users: invite, remove, change a password, reset a forgotten one
- A setup code for the first sign-up, so that a stranger can't claim a new site before its owner
- Admin panel languages, using Paraglide. It is set up but unused, and its sample messages end up in the built package.
- Migrations for changed blocks. Until then, renaming a field or block type loses its content on the page. Each saved block has the version of its definition, to build this on.
- Page templates: saved lists of blocks
- Blocks shared between pages
- Page history
