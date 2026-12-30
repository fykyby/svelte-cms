## Project

`@fykyby/svelte-cms` is a CMS/backend library for SvelteKit, installed as a package. The consuming app defines blocks and layouts in code, adds the admin panel's route at `/_/admin`, and adds a catch-all route that renders pages from CMS data.

- `src/lib` is the package. `src/routes` is a showcase app that uses it the way a consumer would.

## CMS decisions

- **Blocks are full page sections** (hero, CTA), edited with forms in the admin. No nesting and no visual editor. Smaller components are only used in code, to build blocks.
- **A block is a field definition plus a Svelte component, in separate files.** The fields drive the prop types, admin form and validation. The definition must not import its component: that makes the types circular.
- **Layouts work like blocks**: fields plus a component. Their content (header, footer) is saved once and shared by every page that uses the layout. They don't contain blocks. A layout's optional `title` function decides how page titles look, such as with the site's name after them.
- **Any block can be shared.** Editors make a named shared block from one on a page, or in its own list. Pages only store its id, so its content is the same everywhere. It has its own draft and Publish button. Publishing a page never changes a shared block that is already live, but one that was never published goes live with the first page that has it. It can't be deleted while a page's draft or live version has it, and detaching it copies its live content to the page.
- **Settings are how a block looks in its place on a page**, such as the space around it or which variant of a section it is, not what it says. The app defines them with `settings` in `defineBlock`, from the same fields as the content, and the component gets them as `settings`. Editors change them in a dialog. They are saved with the page, as only what differs from the defaults, so a shared block can have other settings on each page. Sharing or detaching a block keeps them. Layouts and items have none. The showcase's are in `src/cms/section.ts`, as how they look is up to the app. So is the anchor that links like `/about#team` lead to: the package gives blocks no `id`.
- **A page's path isn't part of its draft.** Changing it moves the live page at once. The title, meta description, layout and blocks wait until the page is published.
- **Collections** are lists of items with the same fields, such as posts. They are defined in code and have no component. Items have their own draft and Publish button. `publishedAt` is when an item first went live, and doesn't change when it is published again.
- **One page shows all items of a collection**, at a path like `/posts/[slug]`. It is chosen when the page is created, and each collection has at most one, so that an item has one address. A normal page with the same path goes first.
- **That path can have relations before the slug**, like `/[category.section]/[category]/[slug]`: `[category]` is the slug of the item's category, and `[category.section]` that of the section of its category (`core/item-paths.ts`). They have to be `required`, point to one item, and not be `relation('self')`. Slugs stay unique in the whole collection. The live version of an item decides, so another category moves it once it is published. If an item in the address isn't live, it has no address, and the editor says so. An address with other relations than the item has now redirects to it, temporarily, so these changes need no saved redirects. Only build the address of an item with `getItemPaths`.
- **Any block can show an item, by connecting its fields.** On the page of a collection, editors connect a field of a block to one of the item with the same kind of value, and a new block starts with those of the same name connected. The block and its component don't know about it: `connections` is saved next to the block's `data`, and the item's values are read by the block's own fields. A connection that no longer works is ignored.
- **A `relation(categories)` field points to an item of another collection**, such as the category of a post, and saves its id. `many: true` lets it point to several, in the editor's order, like the tags of a post. `unique: true` lets only one item point to each, for one-to-one, and both together are one-to-many from the side of the one. Only collections can have them, not blocks, layouts or settings. It takes the definition of the other collection, so two collections can't point to each other. Components get the live item, with its own relations, or undefined if it isn't live or was deleted, even if the field is required. With `many` they get an array of those that are live. A connection shows one of its fields, like `category.name`, and those of several items with commas between them.
- **`relation('self')` points to the same collection**, such as the posts to read next or the parent of a category. Items can point to each other in a circle, so the ones that it shows come without their own `relation('self')` fields, in their types too, and they are loaded only one step deep. An item can't point to itself. It can't be in an `array()`.
- **`unique` is checked when an item is published**, against what is live. Drafts can be saved with a conflict, but the dialog to choose items doesn't offer those that are taken.
- **Relations are saved on one side only.** The editor of a category finds the posts that point to it, shows the first ones, and links to the list of posts with a filter for the rest. A dialog there chooses many posts at once. It changes only the relation, in their drafts, and also in what is live if the editor turns that on. A relation inside an `array()` is only shown there. An item that is used can be deleted: the dialog says where it is used, as with files.
- **Text can show other kinds of values in a format**, like a date as `January 15, 2026`. Some are built in, in the `locale` of the config, which is the one language of the site. Apps add their own with `defineFormat`. The connection saves the format's name.
- **Editors can fill a list with a collection**, on any page: they connect an `array()` of a block and choose what each item puts in its fields, the order and how many. The component gets the same array as when it is typed. With `paginate: true` it gets an `ItemList`, to link to the other pages. Editors can turn the pages of such a list off (`singlePage`), so that it only shows the first items. Only the lists of blocks on a page can be filled, not those in layouts, shared blocks or other lists.
- **A filled list can also have fixed values and filters.** A fixed value is typed once and is the same for every item, such as `Read more`. Items have to pass all filters, which run in the database (`item-filters.ts`), so that the pages of the list stay right. `today` follows the `timeZone` of the config. On the page of the same collection, a list can compare with the current item and leave it out. A filter that no longer works is ignored.
- **Lists can be filtered by a relation**, such as the posts whose category is the one that the page shows. Visitors choose it by its slug, like `?category=news`, from the first 100 live items. A relation inside an `array()` is shown and found from the other side, but lists can't be filtered by it.
- **Editors can also filter a list by a relation of a related item**, such as the lessons whose topic is in a section (`topic.section`), through as many collections as needed (`through` in `core/filters.ts`). It follows live items. It can't be compared with those of the current item (`same`), and visitors can't choose it.
- **Visitors can filter, sort and search a filled list** with `paginate: true`, as far as an editor turns it on for that list. Their choices are in the address, like `/posts?category=news&sort=-date&search=svelte`, and anything that isn't turned on or no longer exists is ignored. The component gets `controls` with the list. How they look is up to the app, so the package has no component for them: the showcase's is `src/cms/components/ListControls.svelte`. Links to other choices and pages come from `listHref`, which keeps the rest. All of it has to work without JavaScript. Lists on the same page share the choices, and search engines are sent to the address without them.
- **A block with `item: posts`** is for what connections can't do, such as calculating something from several fields. It gets the whole item as a typed `item` prop and can only be added to the page of that collection. Neither it nor a block with connections can be shared.
- **Lists of items can also be set in code**, with `items(posts, { … })`, which has nothing for editors to fill in. `pick` keeps the other fields from being sent to the browser. In a layout it needs a `limit`.
- **The pages of a list** are at `?page=2`, which is a 404 past the end. Lists on the same page share the number.
- **A slug isn't part of an item's draft**, just like a page's path: changing it moves the live item at once, and the admin offers a redirect. The editor of an item shows it above the fields, read-only, with a button for the dialog that changes it. When the page of a collection moves, one redirect from `/posts/[slug]` is for all of its items. If the new path has relations that the old one doesn't, the item is looked up by its slug. One for an exact path goes first.
- **A collection can use IDs instead of slugs**, with `slug: 'id'`: a new item gets a random one like `k7m2xq9d` instead of one from its title, and editors can type their own. It is saved as the item's `slug` and works the same everywhere, `/jobs/[slug]` included; the admin only calls it "ID". It isn't the `id` of the database, and doesn't keep an item secret.
- **Redirects** are only used for paths without a live page. The admin offers one when the path of a live page changes. Editors choose if one is permanent (301) or temporary (302), and those for paths that changed are permanent. Permanent ones are sent with `no-cache`, as a page can move back. For links inside the app, `getPage` returns the target and `CmsPage` follows it, so that the Back button works.
- **The page for addresses that lead nowhere** is a normal page, chosen in the site settings, so its texts are edited like any other. `getPage` returns it, and the `handle` hook makes the status a 404, also at the page's own address. Until one is chosen and published, visitors get the app's `+error.svelte`. It can't be deleted while it is chosen. The page for a 500 stays in the app's code: it has to work without the database.
- **The favicon is an image from the media library**, chosen in the site settings. PNG icons are made from its largest size (`core/site-icons.ts`) when a browser first asks for one, and kept next to the image. Their address has the image's folder, so they change when it is replaced. `CmsPage` and `CmsAdmin` link to them. Until one is chosen, browsers look for `/favicon.ico`, so apps put their own icon there: a `<link>` of their own would compete with the chosen one.
- **Pages** have a path, a layout and an ordered list of blocks stored as JSON, with separate draft and published content.
- **When a block's definition changes**, fill missing fields with defaults and skip unknown block types. Old content must never crash a page.
- **Uploaded images are converted to WebP in several widths, and the original isn't kept.** New widths can only be made from the largest one, 2560 pixels. These files never change, so browsers can keep them forever.
- **The media library takes any file.** Files other than JPEG, PNG, WebP, AVIF and TIFF are kept as they are, SVG and GIF included, and are always sent as downloads: opened on the site's own address, an HTML or SVG file could run scripts there.
- **Replacing a file keeps its id**, so it changes everywhere it is used, and at once. The new file goes into a new storage folder. A download link has the id, not the folder, so it keeps working. An image can only be replaced with an image.
- **The app picks where files are kept**: `localFiles(…)` or `s3(…)`, passed to `createCms` as `storage`. The `handle` hook serves them under `/_/media`. If the storage has a public address, images load from there and downloads redirect to it.
- **The app picks how emails are sent**: `smtp(…)`, `resend(…)`, or `logEmails()`, which prints them in the console during development, passed to `createCms` as `email`. Without it, users can't reset a password or change their email. Never fall back to `logEmails()` in production: the links in the logs could be used to take over an account.
- **`image()` and `file()` fields save the id from the media library.** Components get the attributes of an `<img>`, or a file's `url`, `name`, `type` and `size`. Both are undefined if the file was deleted, even if the field is required.
- **A `link()` field leads to a page or an item**, which editors choose, or to an address that they type. A chosen one is saved by its id, as `page:<id>` or `item:<id>`, and components get its current path, so links follow when it moves. Editors can add an end to the address, like `#team` or `?category=news`, which is saved after the id. Links in rich text work the same. Components get an empty string if the page or item isn't live or was deleted, even if the field is required, and should leave the link out then. In rich text, only the text of such a link stays. Typed paths are never turned into chosen ones.
- **`date()` and `time()` fields save text**, like `2026-05-31` and `09:30`, without a time zone. An empty `number()` is saved as null, and components get undefined, even if the field is required.
- **The `min` and `max` of an `array()`** are only checked when it is published. Components can get fewer or more items from content that is older than the limits.
- **Rich text is edited with Tiptap and saved as its JSON**, never as HTML. `core/rich-text.ts` lists what it can have, and leaves out the rest whenever it is read. Pages show it with `RichText`, which doesn't use `{@html}`. Tiptap must only be imported in `admin/rich-text`, which loads when a block needs it, so that visitors never download it. Images in it are saved as their id and a caption, and `images: true` turns them on. Up to three can be next to each other in an `imageRow`.
- **Languages are for the admin panel only.** Site content has one language: don't add locales to pages, paths or blocks.
- **The CMS is its own backend and owns its database tables.** It connects, creates its tables in the `cms` Postgres schema and runs its migrations by itself. The app only passes a connection string, a secret and its origin to `createCms`, and never queries the tables. Package code must not read the app's env variables.
- **Blocks save the version of their definition**, so migrations for changed blocks can be added later.
- **A package can't add routes.** The app adds small route files that call into the package.
- **The admin panel lives at `/_/admin`.** Paths starting with `/_` are reserved for the CMS, and pages can't use them. Put anything else the CMS needs to serve under `/_` too.
- **The first visitor creates the admin account** when there are no users. After that, nobody can sign up.

## Data loading

Use SvelteKit's remote functions and Svelte's async features. Both are experimental and turned on in `vite.config.ts`, and apps that install the package must turn them on too. Check the current Svelte docs or the installed types before using them, as the API can change.

- Read data with `query` and `await` it in the component. Write with `form`, or `command` when there is no form. Don't use `load` functions, form actions or `+server.ts` when a remote function can do it.
- Show loading and errors with `<svelte:boundary>`.
- **Every remote function is a public endpoint.** Validate its input with a schema, and check the user's session inside each admin function. Hiding a page doesn't protect its functions.
- Start every admin query and form with `await requireAdmin()`. It sends anyone who isn't logged in to the login page. Use `form` for admin writes, not `command`, which can't redirect. Queries can't set cookies, so sessions are renewed in the `handle` hook instead. Better Auth's own endpoints aren't exposed.
- To show what is wrong with a form, throw a `ContentError` in the service (a `PathError` if it belongs to the path field) and turn it into a form issue in the remote function, as `admin-pages.remote.ts` does.
- `form.submit()` also returns true when the server redirects to the login page. Return something from every admin form, and check `result` before telling the user that it was saved.
- Saving and publishing are separate: Publish puts the saved draft live, so it is only available when everything is saved. It asks for confirmation. Unpublishing keeps the draft.
- Forms with the same `.for(key)` are shared, and stop updating once the component that created them is gone. If two components can show the same form, use `$props.id()` as the key. Don't call `.for()` in a `$derived`. SvelteKit fills in a missing `id` field with the key, so don't name an optional field `id`.
- The admin shows pages by their path. The title is only for browsers and search engines, and is set in the page's settings.
- Every admin page uses `AdminPage`, which has the sticky header. The header always has the same height and has no action buttons: they go on the left of a `Toolbar` above the content, with the search on the right. The titles of editors start with what is edited, like `Page: /about`, and `AdminPage` adds ` - CMS` in the browser's tab. Lists that can be reordered use `admin/sortable`, which works with a mouse, touch and the keyboard.
- **Most admin pages shouldn't scroll themselves, but have sections that do.** Use `fill` on `AdminPage`, and let what can get long take the height that is left, so that the buttons above it and the pages of the list below it stay in view. Give such a section a minimum height, so that it stays usable: in a window that is too low for it, the page scrolls as well. On phones and in very low windows, only the page scrolls (`cms-fill:`).
- Tables go in a `TablePanel`, which does this: their rows scroll below the headings. In the media library, the files do.
- Editors sort a table by its headings (`SortHead`): one way, the other way, then as it was. The order is in the address, like `?sort=-title`, and the database does it (`sortBy`), as a table only has one page of the list. The columns that are fields have a prefix there (`getColumnSort`). They are sorted by what they show: relations by the title of the first item, and choices in the order of the definition. Rows without a value go last. Links can't be sorted by, as they are saved as ids. Layouts and collections are always in the order of the config.
- Layouts, shared blocks and items are edited with the same `ContentEditor`. Layouts and collections come from the config, so they can't be created, deleted or unpublished in the admin.
- The site settings, and the account page of the signed-in admin, are lists of rows, each with a dialog to change it. Don't put their forms on the page itself.
- The list of a collection's items has filters and columns, which come from its fields (`core/item-lists.ts`). Filters and the search are in the address, so that links can open the list with them, and the way back from the editor keeps them. A collection can choose its `columns`. Editors can choose others, which only their browser remembers.
- Tables with rows that can be published or deleted have checkboxes (`admin/bulk`). While some are checked, the actions for them take the place of the other buttons in the `Toolbar`. Only rows that are in view can be selected: another search, filter or page starts again. A row that can't be changed doesn't keep the others from it (`changeEach` on the server): the dialog says what is wrong with it, and it stays selected. Layouts can't be selected, as there are few and most of these actions don't exist for them.
- Fields that point to something else, like an image or an item, use `PickerField`: a box like an input, with a row of buttons and what is chosen below it. If there can be several, they can be folded, and scroll in the box when there are many. The related items next to an editor have their buttons on top, too.
- The dialogs to choose items use `ItemChooser`. It can sort them, and puts those that were already chosen in a group at the top. What is checked while it is open doesn't move. In all dialogs with a long list, only the list scrolls, in a bordered panel, so that the title and buttons stay in view.
- Editors fill the window (`fill` on `AdminPage`): the buttons stay in view, and only the list of blocks and the form scroll, each in its own panel. Put forms in a `FormPanel`. On phones and in low windows the page scrolls instead, and the `docked` toolbar stays below the header; its `ToolbarButton`s are only icons on phones. The `cms-fill:` variant in `styles.css` says which of the two it is.
- The block list of the page editor always fits in the window, with the button to add a block. Its blocks scroll inside it.
- The page editor sends its blocks as JSON in one form field, as their fields depend on the config. Pages and layouts can be saved with mistakes, but not published: the browser and the server check them with the same schemas.
- A saved block that is no longer in the config stays in the draft unchanged. Only the user removes it.
- Sign in through `auth.signIn`, which goes through Better Auth's request handler. Calling `auth.api` directly skips the limit on login attempts.
- Send everything that checks a password through `post` in the auth service, for the same reason. Changing the email or password needs the current password. For a new email, the page that its link opens asks for it, not the dialog that sends the link: with a typo in the address, a stranger gets the link, and could take over the account.
- Asking to reset a password gives the same answer, just as fast, when nobody has that email. Don't wait for the email to be sent; a failure is only logged.
- Start the names of secret form fields with `_`, like `_password`, so that SvelteKit doesn't send them back.
- Lists that can grow are loaded one page at a time: `paginate` on the server, `ListPagination` in the admin. Tables keep the search, order and page in the address, as `?search=about&sort=-title&page=2`, and so does the page editor, for the way back. Never load a whole list to show it.
- A dialog closes itself with `open = false`, and calls `onclose` from `onOpenChangeComplete`. The parent removes it only then, as it would otherwise be gone before it fades out.
- Confirm what only changes the browser's state with `ConfirmDialog`.
- After a write, refresh only the queries it changed. If only the browser knows a query's arguments, like a search or the open page of a list, send the form with `.updates(query)` and call `requested(query, limit).refreshAll()` on the server. If it changed none, send it with an empty `.updates()`: otherwise SvelteKit refreshes all of them, and the login page's `checkAuthPage` then sends the admin to the list of pages.
- A field's `read` gives what is saved, for the editor. Its `show` gives what components get. Drafts can have text that isn't allowed, like a `javascript:` link, so `show` must leave it out.
- Keep `@sveltejs/kit` in `peerDependencies`. SvelteKit ignores a package's `.remote.ts` files without it.

## Code structure

Write production-quality code that can grow: clear module boundaries, strict types, and tests for logic. Don't add abstractions before something needs them.

```
src/lib/
  core/      fields, block, layout and config definitions; runs anywhere
  server/    database schema, auth and services (pages, layouts, collection items, shared blocks, redirects, site settings), image storage, email
  remote/    *.remote.ts files, one per feature
  site/      components that render pages
  admin/     admin panel, one folder per feature
```

- `core` imports nothing from the other folders. `site` and `admin` get data only through `remote`, never from `server`.
- Remote functions stay thin: validate, check access, call a service. Queries and business rules live in `server` services, which can be tested without a request.
- `server/index.ts` imports `$app/server`, which keeps it out of the browser. SvelteKit doesn't protect a `server` folder by its name once the package is installed, so apps must only reach server code through that entry.
- Inside `src/lib`, import with relative paths ending in `.js`. Paths ending in `.ts` work here but break in the built package.
- `src/cms` holds the showcase's blocks, layouts and collections. Components that are only used in code, to build them, go in `src/cms/components`. `e2e` has the end-to-end tests, and unit tests sit next to the code.
- Tailwind doesn't scan installed packages, so apps import `@fykyby/svelte-cms/styles.css`, which tells it to. The showcase does the same, and `src/routes/layout.css` leaves `src/lib` out of its own scan so that missing styles show up here too.
- Export only what apps need. Everything exported is public API.

## Commands

- `npm run check`, `npm run lint`, `npm run format`
- `npm run test:unit -- --run`, `npm run test:e2e` (builds the app first, and uses its own database: the one in `DATABASE_URL` with `_test` added). Tests of the admin run at the same time, also those in one file, so each needs its own paths and file names. Animations are off, except in tests that turn them on
- `npm run prepack` builds and checks the package, which the end-to-end tests don't do. `npm test` runs everything
- `npm run db:seed` saves the showcase's example pages, replacing them if they exist
- `npm run db:generate -- --name <what-changed>` after changing the database schema. It writes the migration and embeds it in the package; databases update when the CMS next connects. Never edit a migration that has been released.
- `npm run auth:schema` after changing the Better Auth options, then `db:generate`

## Uploads

SvelteKit's Node server refuses requests over 512 KB, so apps have to set `BODY_SIZE_LIMIT` in production. The largest file for the media library is `createCms`'s `maxUploadSize` (100 MB by default). Apps should pass it the value of `BODY_SIZE_LIMIT`, as the showcase does, so that one variable sets both. A request is about a kilobyte larger than its file, so the server refuses a file of exactly the limit, which is fine. The dev server has no limit. `sharp` is a native module: it is only imported when an image is uploaded, or an icon is made.

## UI

This app uses @fykyby/svelte-ui. Its guides are in `node_modules/@fykyby/svelte-ui/dist/`.

- Before you write markup or styles, read `DESIGN.md`.
- Before you use the kit, read `USAGE.md`. It lists every component and section.
- Before you use a component or section, read its example in `examples/`.
- Use a component or section from the kit before you build your own.
- Use the kit's design tokens, never raw colors, sizes or shadows.
