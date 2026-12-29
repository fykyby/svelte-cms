## Project

`@fykyby/svelte-cms` is a CMS/backend library for SvelteKit, installed as a package. The consuming app defines blocks and layouts in code, mounts the admin panel at a URL, and adds a catch-all route that renders pages from CMS data.

- `src/lib` is the package. `src/routes` is a showcase app that uses it the way a consumer would.
- `PLAN.md` has the build steps, API sketches and open questions. Read it before CMS work, and update it when a step is done or a decision changes.

## CMS decisions

- **Blocks are full page sections** (hero, CTA), edited with forms in the admin. No nesting and no visual editor. Smaller components are only used in code, to build blocks.
- **A block is a field definition plus a Svelte component, in separate files.** The fields drive the prop types, admin form and validation. The definition must not import its component: that makes the types circular.
- **Layouts work like blocks**: fields plus a component. Their content (header, footer) is saved once and shared by every page that uses the layout. They don't contain blocks.
- **Pages** have a path, a layout and an ordered list of blocks stored as JSON, with separate draft and published content.
- **When a block's definition changes**, fill missing fields with defaults and skip unknown block types. Old content must never crash a page.
- **Languages are for the admin panel only.** Site content has one language: don't add locales to pages, paths or blocks.
- **The app passes its database connection to the CMS.** Package code must not read the app's env variables.
- **A package can't add routes.** The app adds small route files that call into the package.

## Data loading

Use SvelteKit's remote functions and Svelte's async features. Both are experimental and turned on in `vite.config.ts`, and apps that install the package must turn them on too. Check the current Svelte docs or the installed types before using them, as the API can change.

- Read data with `query` and `await` it in the component. Write with `form`, or `command` when there is no form. Don't use `load` functions, form actions or `+server.ts` when a remote function can do it.
- Show loading and errors with `<svelte:boundary>`.
- **Every remote function is a public endpoint.** Validate its input with a schema, and check the user's session inside each admin function. Hiding a page doesn't protect its functions.
- After a write, refresh only the queries it changed.
- Keep `@sveltejs/kit` in `peerDependencies`. SvelteKit ignores a package's `.remote.ts` files without it.

## Code structure

Write production-quality code that can grow: clear module boundaries, strict types, and tests for logic. Don't add abstractions before something needs them.

```
src/lib/
  core/      fields, block, layout and config definitions; runs anywhere
  server/    database schema, auth and services (pages, layouts)
  remote/    *.remote.ts files, one per feature
  site/      components that render pages
  admin/     admin panel, one folder per feature
```

- `core` imports nothing from the other folders. `site` and `admin` get data only through `remote`, never from `server`.
- Remote functions stay thin: validate, check access, call a service. Queries and business rules live in `server` services, which can be tested without a request.
- Files in `server` import `$app/server`. SvelteKit doesn't protect a `server` folder by its name once the package is installed.
- Export only what apps need. Everything exported is public API.

## Commands

- `npm run check`, `npm run lint`, `npm run format`
- `npm run test:unit -- --run`, `npm run test:e2e` (builds the app first)
- `npm run auth:schema` after changing the Better Auth config, then `npm run db:push`. If Better Auth's tables are missing from the schema, every page returns a 500 and the log shows no reason.

## UI

This app uses @fykyby/svelte-ui. Its guides are in `node_modules/@fykyby/svelte-ui/dist/`.

- Before you write markup or styles, read `DESIGN.md`.
- Before you use the kit, read `USAGE.md`. It lists every component and section.
- Before you use a component or section, read its example in `examples/`.
- Use a component or section from the kit before you build your own.
- Use the kit's design tokens, never raw colors, sizes or shadows.
