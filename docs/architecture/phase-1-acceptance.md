# Phase 1 acceptance: public website and visual identity

**Status:** accepted by the owner on 25 November 2026 (the acceptance checklist was confirmed in chat).

This record lists what Phase 1 delivered, how each part was verified, and what remains open. Results come from the owner's terminal output and browser checks, except where marked as computed by the assistant.

## 1. What Phase 1 delivered

| Batch | Delivered |
|---|---|
| 1 | Design tokens, shared UI components, public layout, responsive header and accessible mobile menu, footer, routing for all public pages, development-only `/dev/status` and `/dev/design` pages excluded from production |
| 2A | Homepage structure: hero, introduction, featured collections, services, selected work, testimonials, Instagram and booking sections, all labelled placeholders |
| 2B | `motion` package, reveal animations (headings, frames, service rows), reduced-motion handling, `LazyMotion` to limit bundle size |
| 3A | About, Services, Contact, Booking, Privacy and Terms page structures (placeholders; no forms; legal pages are outlines only) |
| Build fix | Build scripts set `NODE_ENV=production`, after finding that the root `.env` made "production" builds bundle development React |
| 4A | Per-page metadata, route table, sitemap and robots written at build time, indexing off by default with a launch guard, minimal JSON-LD |
| 4B | Hydration-safe components, server entry, prerender script, `canHydrate` guard, `404.html` |
| Review | `README.md`, `frontend-build-and-seo.md`, `design-system.md`, measured contrast |

## 2. Verification record

| Check | Result | Source |
|---|---|---|
| Type-check | Pass | Owner's terminal output |
| Web tests | 60 of 60 pass | Owner's terminal output |
| API tests | 3 of 3 pass (unchanged since Phase 0) | Phase 0 record |
| Production build, four steps | Pass; 10 files prerendered | Owner's terminal output |
| Client JavaScript | 374.16 kB (120.67 kB gzipped) | Owner's terminal output |
| Static HTML contains each page's heading, title and canonical link, and the home page has JSON-LD | Pass | Owner's `curl` output |
| Browser hydration of prerendered pages | Pass, no console errors | Owner's browser checks |
| Layouts at about 375px, 768px and 1440px | Pass | Owner's reports |
| Keyboard navigation, skip link, mobile menu, reduced motion | Pass | Owner's reports |
| Development pages absent from production | Pass | Owner's preview and build checks |
| Indexing off: `robots.txt` disallows everything, pages are `noindex, nofollow` | Pass | Owner's output |
| Launch guard (build fails if indexing is on with a localhost URL) | Confirmed in the acceptance checklist; individual output not recorded | Owner's statement |
| Contrast of all text and focus-ring pairs used | All pass; pink and rose are restricted to decoration or large type | Computed by the assistant with the WCAG 2.x formula, not a third-party checker |
| `.gitignore` keeps Prisma migrations tracked and ignores `dist-ssr` | Pass | Owner's output |

## 3. Decisions and deviations

- The desktop navigation starts at 1024px, not 768px, because seven items do not fit comfortably on tablets.
- Secondary text uses a dedicated `muted` token instead of semi-transparent charcoal.
- Prerendering uses a small custom script with no new runtime dependency, instead of a library or a framework change.
- Page titles are still set by `usePageTitle`; the prerender writes the same titles from the route table.
- `vite preview` is not a valid way to check prerendered pages; a static server is used instead.

## 4. Mistakes found and corrected during Phase 1

- Production builds were really development builds (caused by `NODE_ENV=development` in the root `.env`). The first explanation given for the dev-page chunks was wrong. Fixed by setting `NODE_ENV=production` in the build scripts.
- The `motion` cost was underestimated at first and reduced with `LazyMotion`. Its real share was about 15% of the bundle; the larger cost was the development React build.
- An appended `.gitignore` line merged into the Prisma migrations exception because the file had no final newline. Repaired and verified.

## 5. Open items carried forward

- **Content from the owner:** logo, photographs, brand copy, own page descriptions, reviewed Privacy and Terms text, real contact details, production domain and an `og:image`.
- **Before enabling indexing:** the checklist in `frontend-build-and-seo.md` section 6.
- **Optional:** the Vite config import-extension fix, and the one-line `preview` script change.
- **Dynamic pages:** collection pages in Phase 2 need a build-time data approach for prerendering.
- **Phase 2 clean-up:** remove the placeholder `SystemCheck` model, relax Helmet's `Cross-Origin-Resource-Policy` for image routes, and move the duplicated health types into `packages/types`.
- **Still outstanding from Phase 0:** no Playwright end-to-end tests yet, Prisma stays on v6, the pnpm native-binary notice, and the development database password is a placeholder.

## 6. Next

Phase 2 (gallery engine and media management) starts only after the owner approves it.
