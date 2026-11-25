/**
 * The public routes that search engines may index. Single source of truth for
 * page metadata and the sitemap. This file must stay free of browser-only
 * code (no import.meta), because vite.config.ts imports it at build time.
 *
 * DEVELOPMENT PLACEHOLDER: the descriptions are neutral stand-ins that make
 * no claims. Replace them with the owner's own wording.
 */
export interface PublicRoute {
  readonly path: string;
  /** Matches the page's own title. Omitted for the home page. */
  readonly title?: string;
  readonly description: string;
}

export const publicRoutes: readonly PublicRoute[] = [
  {
    path: "/",
    description: "CocoNaesh Visuals: photography from India.",
  },
  {
    path: "/about",
    title: "About",
    description: "About CocoNaesh Visuals, photography from India.",
  },
  {
    path: "/portfolio",
    title: "Portfolio",
    description: "Portfolio of CocoNaesh Visuals.",
  },
  {
    path: "/services",
    title: "Services",
    description: "Photography services from CocoNaesh Visuals.",
  },
  {
    path: "/testimonials",
    title: "Testimonials",
    description: "Client testimonials for CocoNaesh Visuals.",
  },
  {
    path: "/booking",
    title: "Booking",
    description: "Booking with CocoNaesh Visuals.",
  },
  {
    path: "/contact",
    title: "Contact",
    description: "Contact CocoNaesh Visuals.",
  },
  {
    path: "/privacy",
    title: "Privacy policy",
    description: "Privacy policy of CocoNaesh Visuals.",
  },
  {
    path: "/terms",
    title: "Terms and conditions",
    description: "Terms and conditions of CocoNaesh Visuals.",
  },
];

/** Removes trailing slashes so "/about/" and "/about" match. */
export function normalizePath(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}