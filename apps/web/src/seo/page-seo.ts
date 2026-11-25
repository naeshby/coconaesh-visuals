import { normalizePath, publicRoutes } from "../config/routes";
import { siteTagline } from "../config/site";
import type { PageSeo } from "./meta";

/**
 * Looks up the SEO data for a URL path. Routes missing from the route table
 * (the 404 page, development pages) are never indexable. Shared by the Seo
 * component and the prerender step.
 */
export function getPageSeo(pathname: string): PageSeo {
  const path = normalizePath(pathname);
  const route = publicRoutes.find((item) => item.path === path);

  return route
    ? { ...route, indexable: true }
    : { path, description: siteTagline, indexable: false };
}