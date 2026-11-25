// Pure helpers, shared by the app and by vite.config.ts at build time.

export const defaultSiteUrl = "http://localhost:5173";

/** Trims whitespace and trailing slashes. Falls back to the local default. */
export function normalizeSiteUrl(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim().replace(/\/+$/, "");
  return trimmed === "" ? defaultSiteUrl : trimmed;
}

/** True for localhost addresses, which must never be used at launch. */
export function isLocalSiteUrl(siteUrl: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(siteUrl);
}

/** Joins the site URL and a route path. The home page ends with a slash. */
export function absoluteUrl(siteUrl: string, path: string): string {
  return path === "/" ? `${siteUrl}/` : `${siteUrl}${path}`;
}