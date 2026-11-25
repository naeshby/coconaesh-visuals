import { normalizeSiteUrl } from "../seo/site-url";

/** Public site URL, from VITE_SITE_URL. Used for canonical and Open Graph URLs. */
export const siteUrl = normalizeSiteUrl(import.meta.env.VITE_SITE_URL);

/**
 * Search indexing stays off until VITE_ALLOW_INDEXING is "true". Turn it on
 * only at launch, once the content is real and VITE_SITE_URL is the real domain.
 */
export const allowIndexing = import.meta.env.VITE_ALLOW_INDEXING === "true";