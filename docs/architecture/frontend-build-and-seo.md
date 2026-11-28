# Frontend build, prerendering and SEO

Applies to `apps/web`. Written at the end of Phase 1 (Batches 4A and 4B).

## 1. Overview

The public website is a Vite and React single-page app. Search engines and visitors on slow connections should still receive real content, so every public page is also **prerendered to static HTML at build time**. The browser then takes over (hydrates) the prerendered page.

Only the `dist/` folder is deployed. `dist-ssr/` is a build-time intermediate. It is git-ignored and must never be deployed.

## 2. The build pipeline

Run from the repository root:

```fish
pnpm --filter @coconaesh/web build
```

This runs four steps (defined in `apps/web/package.json`):

| Step | Script | What it does |
|---|---|---|
| 1 | `tsc --noEmit` | Type-checks the app |
| 2 | `build:client` | `NODE_ENV=production vite build`. Writes `dist/`, plus `sitemap.xml` and `robots.txt` (see section 5) |
| 3 | `build:server` | `NODE_ENV=production vite build --ssr src/entry-server.tsx --outDir dist-ssr`. Compiles the server entry |
| 4 | `prerender` | `NODE_ENV=production node scripts/prerender.mjs`. Renders each public route and writes `dist/index.html`, `dist/<route>/index.html` and `dist/404.html` |

### Why the scripts set `NODE_ENV=production`

The root `.env` contains `NODE_ENV=development` (the API reads it). Vite reads the same file through `envDir: "../.."` and treats that value as a request for a development build. Before the scripts set `NODE_ENV` explicitly, "production" builds bundled React's development builds (about 608 kB of JavaScript instead of about 370 kB) and left development-only routes enabled. Do not remove `NODE_ENV=production` from the build scripts. The dev server (`pnpm dev:web`) is unaffected.

## 3. How prerendering works

| Piece | File | Role |
|---|---|---|
| Server entry | `src/entry-server.tsx` | Exports `prerenderPaths`, `notFoundPath`, `render(url)` and `renderPage(url, template)` |
| Prerender script | `scripts/prerender.mjs` | Plain Node. Imports the compiled server bundle, reads the built `dist/index.html` as a template, writes one HTML file per route |
| HTML helpers | `src/seo/html.ts` | `injectPage` writes the title, head tags and rendered markup into the template. It **throws** unless the template has exactly one `<title>`, one `</head>` and an empty `<div id="root"></div>`, so a bad prerender fails the build instead of shipping |
| Page SEO lookup | `src/seo/page-seo.ts` | `getPageSeo(path)`: shared by the server entry and the `Seo` component |
| Hydration guard | `src/lib/hydration.ts` | `canHydrate`, `beginHydration`, `endHydration`, `isHydrating` |
| Entry point | `src/main.tsx` | Hydrates prerendered markup when it matches the address, otherwise renders from scratch |

### The root marker

Each prerendered page's root element carries `data-prerender`, naming the page the markup was rendered for (`/about`, `/`, or `404`). `main.tsx` hydrates only if the marker matches the current address (`canHydrate`). If a server answers with a different page (a preview server's fallback, a stale cache), the app clears the root and renders normally. A prerendered `404.html` hydrates only for addresses that are not real pages.

### Head tags

Prerendered pages contain their own head tags, each marked `data-prerendered="seo"`. Once React is running, the `Seo` component removes those and renders its own copies, so each tag exists exactly once. The `Seo` component renders its head tags only after mounting; the JSON-LD script (home page only) renders immediately so it matches the server HTML.

### Animations and hydration

`Reveal` and `ImageFrame` use the `useRevealMode` hook (`src/lib/useRevealMode.ts`):

- On the server, and while hydrating, the first render is static, so the markup matches.
- After hydration, an element already in view stays static (no flash). One below the fold upgrades to the animated version.
- With no prerendered HTML (development, client-side navigation) elements start animated, as designed.
- Reduced motion, or no `IntersectionObserver`, always means static.

Animated elements carry `data-reveal="animate"`.

## 4. Testing prerendered pages

- **Automated:** `src/entry-server.test.tsx` renders `/`, `/about` and `/services` to HTML, hydrates each in a browser-like environment and fails on any hydration error. `src/seo/html.test.ts` and `src/lib/hydration.test.ts` cover the helpers.
- **Manual:** do **not** use `vite preview`. It answers every path with the root `index.html`, so prerendered subpages are never served. Use a static file server instead:

```fish
pnpm --filter @coconaesh/web build
python3 -m http.server 4174 --directory apps/web/dist
curl -sL http://localhost:4174/about | grep -o '<h1[^>]*>[^<]*'
```

In the browser, open `http://localhost:4174/about/`, check the Console for hydration warnings, and run:

```js
[
  document.querySelectorAll("title").length,
  document.querySelectorAll('meta[name="description"]').length,
  document.querySelectorAll('meta[name="robots"]').length,
  document.querySelectorAll('link[rel="canonical"]').length,
  document.querySelectorAll("[data-prerendered]").length,
]
```

The expected result is `[1, 1, 1, 1, 0]`.

## 5. Page metadata, sitemap and robots

`src/config/routes.ts` is the **single route table** for public pages: path, title and description. The metadata, the sitemap and the prerender all read it. The descriptions there are neutral placeholders and must be replaced with the owner's wording.

`src/seo/meta.ts` builds the tags as plain data (`buildPageMeta`): description, robots, canonical link, Open Graph tags and `twitter:card`. The client renders them with React, and the prerender writes the same data as strings.

Pages that are not in the route table (the 404 page, development pages) are always `noindex, nofollow` with no canonical link.

A `vite.config.ts` plugin (`seoFiles`) writes `sitemap.xml` and `robots.txt` into every client build.

### Adding a new public page

1. Create the page and add its `<Route>` in `src/App.tsx`.
2. Add an entry (path, title, description) to `src/config/routes.ts`. The sitemap, the metadata and the prerender follow automatically.
3. Keep the title in `routes.ts` identical to the title the page passes to `usePageTitle`.
4. Run the tests. `src/config/routes.test.tsx` fails if a listed route is not served by the app.
5. Build, and check that `dist/<path>/index.html` exists.

## 6. The indexing switch

| Variable | Default | Meaning |
|---|---|---|
| `VITE_SITE_URL` | `http://localhost:5173` | Public site URL, used for canonical links, Open Graph URLs and the sitemap |
| `VITE_ALLOW_INDEXING` | `false` | Search indexing is off until this is exactly `true` |

Both live in the root `.env` (and `.env.example`). They are public values, not secrets.

| | `VITE_ALLOW_INDEXING=false` | `VITE_ALLOW_INDEXING=true` |
|---|---|---|
| Robots meta tag | `noindex, nofollow` | `index, follow` (indexable pages only) |
| `robots.txt` | `Disallow: /`, no `Sitemap:` line | `Allow: /` and a `Sitemap:` line |

**Launch guard:** the build **fails** if `VITE_ALLOW_INDEXING` is `true` while `VITE_SITE_URL` points to localhost. The build also warns if `VITE_SITE_URL` is not set at all.

### Before switching indexing on

- All page copy is real. No `CopyPlaceholder` blocks remain, and the Privacy and Terms pages contain reviewed legal text, not outlines.
- The route table descriptions are replaced with real ones.
- `VITE_SITE_URL` is the real production domain, set in the production environment.
- An `og:image` has been added (none exists yet, because there is no real photograph).
- The structured data has been extended with real business details (see below).

## 7. Structured data

The home page carries JSON-LD with a `WebSite` and an `Organization` containing only the site name, its URL and the Instagram profile. Address, phone and opening hours are added only once the owner supplies them.

## 8. Known limitations and follow-ups

- **Dynamic pages.** The prerender covers pages whose content is known at build time. Collection pages in Phase 2 depend on database content and need a build-time data fetch or another approach.
- **Hero entrance.** On prerendered pages the hero's entrance animation does not play, because the hero is already in view at load. Below-the-fold reveals still animate.
- **Footer year.** It is fixed at build time. A page built in December and visited in January could produce a one-text hydration warning. It recovers harmlessly.
- **Titles.** `usePageTitle` sets the tab title in the browser, and the prerender writes the same title from the route table. Keep the two in step.
- **No `og:image`.** Added when a real photograph exists.
- **Vite config warning.** The build prints a notice that `vite.config.ts` and `src/seo/files.ts` import without file extensions. It does not affect the build. The planned fix is to add `.ts` to those imports and set `allowImportingTsExtensions` in `apps/web/tsconfig.json`.
