# Plan

What to build, in order. The decisions behind it are in `CLAUDE.md`.

## Done

- [x] Working project setup: dev server, database, auth tables, tests, package build
- [x] Template demo code removed
- [x] Step 1: blocks, a layout and the catch-all route. `src/cms` and `src/routes/[...path]` show how an app uses it.
- [x] Admin route at `/_/admin`, with sign-up for the first admin, login and logout

## 2. Admin panel

- [ ] Navigation for the admin panel, in place of the current welcome page
- [ ] Check the session in every admin remote function, and test that each one refuses signed-out users
- [ ] Page list: create, delete, set the path and layout
- [ ] Page editor: add, remove and reorder blocks, with forms generated from their fields
- [ ] Check that paths don't clash with the app's own routes. Paths starting with `/_` are already refused.

## 3. Drafts and layouts

- [ ] Buttons to save a draft, publish and unpublish. Saving and publishing work in the services; unpublishing doesn't exist yet.
- [ ] Preview a draft
- [ ] Edit layout content
- [ ] SEO fields: title, description, share image

## 4. Content

- [ ] Media library and an image field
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
