import { instagram, siteName } from "../config/site";
import { absoluteUrl } from "./site-url";

// Pure functions: no React, no browser APIs. The client renders these tags
// with React, and the Batch 4B prerender step will write the same tags into
// static HTML.

export interface SeoContext {
  readonly siteUrl: string;
  readonly allowIndexing: boolean;
}

export interface PageSeo {
  readonly path: string;
  readonly title?: string;
  readonly description: string;
  /** False for pages that must never be indexed, such as the 404 page. */
  readonly indexable: boolean;
}

export type HeadTag =
  | {
      readonly kind: "meta";
      readonly name?: string;
      readonly property?: string;
      readonly content: string;
    }
  | { readonly kind: "link"; readonly rel: string; readonly href: string };

/** The browser tab title format, shared with usePageTitle. */
export function formatPageTitle(title?: string): string {
  return title ? `${title} · ${siteName}` : siteName;
}

export function buildPageMeta(page: PageSeo, context: SeoContext): HeadTag[] {
  const title = formatPageTitle(page.title);
  const robots =
    page.indexable && context.allowIndexing
      ? "index, follow"
      : "noindex, nofollow";
  const url = page.indexable ? absoluteUrl(context.siteUrl, page.path) : null;

  const tags: HeadTag[] = [
    { kind: "meta", name: "description", content: page.description },
    { kind: "meta", name: "robots", content: robots },
  ];

  if (url) tags.push({ kind: "link", rel: "canonical", href: url });

  tags.push(
    { kind: "meta", property: "og:type", content: "website" },
    { kind: "meta", property: "og:site_name", content: siteName },
    { kind: "meta", property: "og:title", content: title },
    { kind: "meta", property: "og:description", content: page.description },
  );

  if (url) tags.push({ kind: "meta", property: "og:url", content: url });

  // No og:image yet: there is no real photograph to point to.
  tags.push({ kind: "meta", name: "twitter:card", content: "summary" });

  return tags;
}

/**
 * Structured data for the home page. Only facts we actually have: the site
 * name, its URL and the Instagram profile. Address, phone and opening hours
 * are added once the owner supplies them.
 */
export function buildStructuredData(context: SeoContext) {
  const url = absoluteUrl(context.siteUrl, "/");
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", name: siteName, url },
      {
        "@type": "Organization",
        name: siteName,
        url,
        sameAs: [instagram.url],
      },
    ],
  };
}

/** Serialises JSON-LD so it cannot close the surrounding script tag. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}