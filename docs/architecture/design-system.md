# Design system

Applies to `apps/web`. Written at the end of Phase 1.

## 1. Tokens

Defined in `src/index.css` in the Tailwind v4 `@theme` block.

| Token | Value | Use |
|---|---|---|
| `brand-blush` | `#f9dbbd` | Soft section backgrounds (used at 40% opacity), highlights on dark surfaces |
| `brand-pink` | `#ffa5ab` | Decoration only (see section 5) |
| `brand-rose` | `#da627d` | Decoration and large display type only |
| `brand-plum` | `#a53860` | Eyebrows, active navigation, links, focus rings, italic accents |
| `brand-wine` | `#450920` | Headings, primary buttons, dark sections and footer |
| `cream` | `#fbf6ef` | Page background |
| `charcoal` | `#1c1a19` | Body text |
| `muted` | `#5c5755` | Secondary text |
| `cream-deep` | `#f1e6d6` | Empty image frames, quiet surfaces |
| `--ease-editorial` | `cubic-bezier(0.22, 1, 0.36, 1)` | Motion easing |

Typography: Fraunces (display serif) and Inter (body), both self-hosted through Fontsource. There are no third-party font requests.

### Utilities

`container-page` (width and gutter), `section-y` (vertical rhythm), `type-display`, `type-headline`, `type-lead` and `type-eyebrow` (fluid type scale).

## 2. Components

**`src/components/ui/`:** `Container`, `Section` (default, blush and dark tones), `Eyebrow`, `Button` and `ButtonLink` (primary, secondary, text; light and dark tones), `ImageFrame`, `Reveal`, `SectionHeading`, `PageHeader`, `BookingCallout`, `CopyPlaceholder`, `PlaceholderPage`.

**`src/components/layout/`:** `Wordmark` (temporary text identity), `SiteHeader`, `SiteFooter`. `src/layouts/PublicLayout.tsx` wraps every public page.

Use these before writing new styles.

## 3. Conventions

- **Placeholders are always labelled.** Missing copy uses `CopyPlaceholder` ("Copy to be supplied"), unbuilt features say "Not yet functional", and nothing invented is presented as real content. Remove each placeholder as real content arrives.
- **Photography leads.** `ImageFrame` reserves a fixed aspect ratio (portrait, landscape, square, wide), so images never shift the layout. It shows a labelled empty state until a real photograph is supplied.
- **One `h1` per page,** supplied by `PageHeader` (or the hero on the home page).

## 4. Motion and accessibility

- **Reduced motion** is respected in two places: a CSS rule in `index.css` for CSS animations and transitions, and `Reveal` and `ImageFrame`, which render static content when the visitor prefers reduced motion. The CSS rule does not stop JavaScript animations, so the components handle that themselves.
- **Reveal animations** play once. The hero heading and primary hero photograph are never animated, because they are the likeliest largest-contentful-paint elements.
- **Header and mobile menu:** a skip link, `aria-expanded` and `aria-controls` on the menu button, focus moved into the menu on open and back to the button on close, Escape to close, focus kept inside the open menu, closing on navigation and on widening to the desktop layout, and page scroll locked while open.
- **Navigation:** focus moves to the page content on every route change, and the page scrolls to the top.
- **Focus rings:** plum on light surfaces, blush on dark surfaces (`.surface-dark`).
- **Status is never colour-only:** the development status panel pairs each colour with a text label.

## 5. Contrast (measured)

The ratios below were computed on 24 November 2026 with the WCAG 2.x relative luminance formula, using the exact token values and compositing semi-transparent colours over their backgrounds (`blush/40` over cream is `#faebdb`). They were computed with a script, not with a third-party checker, so a second opinion from a contrast tool is welcome. Text needs 4.5:1 (large text 3:1); focus rings and other interface graphics need 3:1.

| Pair | Where it is used | Ratio | Result |
|---|---|---|---|
| charcoal on cream | Body text | 16.13 | Pass |
| muted on cream | Secondary text | 6.62 | Pass |
| muted on cream-deep | Frame labels | 5.77 | Pass |
| muted on blush/40 | Secondary text in blush sections | 6.09 | Pass |
| charcoal on blush/40 | Text in blush sections | 14.84 | Pass |
| plum on cream | Eyebrows, active navigation, links | 5.86 | Pass |
| plum on blush/40 | Eyebrows in blush sections | 5.39 | Pass |
| plum on cream-deep | Plum text on empty frames | 5.11 | Pass |
| wine on cream | Headings, secondary buttons | 14.88 | Pass |
| wine on blush/40 | Headings in blush sections | 13.69 | Pass |
| cream on wine | Dark sections, primary buttons | 14.88 | Pass |
| cream at 80% on wine | Footer and dark-section copy | 9.81 | Pass |
| blush on wine | Dark eyebrows, numerals | 12.11 | Pass |
| cream on plum | Primary button hover | 5.86 | Pass |
| wine on blush | Dark-tone button hover | 12.11 | Pass |
| plum focus ring on cream | Focus ring (3:1 needed) | 5.86 | Pass |
| plum focus ring on blush/40 | Focus ring (3:1 needed) | 5.39 | Pass |
| blush focus ring on wine | Focus ring (3:1 needed) | 12.11 | Pass |

**Colours that must not be used for small text:**

| Pair | Ratio | Rule |
|---|---|---|
| rose on cream | 3.24 | Large display type and decoration only |
| pink on cream | 1.74 | Decoration only, never text |
| rose on wine | 4.59 | Large text only |
| pink on wine | 8.55 | Acceptable on dark surfaces |

Check `grep -rnE 'brand-(pink|rose)' apps/web/src` before adding new uses of pink or rose.
