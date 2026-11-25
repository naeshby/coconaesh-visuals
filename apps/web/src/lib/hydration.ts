import { normalizePath, publicRoutes } from "../config/routes";

// Tracks whether the app is hydrating server-rendered HTML for the first time.
// main.tsx calls beginHydration() before hydrateRoot(); PublicLayout calls
// endHydration() once the first render has been committed. Components read
// isHydrating() while rendering, so anything that mounts later (navigation)
// behaves as a normal client render.

let pending = false;

export function beginHydration(): void {
  pending = true;
}

export function endHydration(): void {
  pending = false;
}

export function isHydrating(): boolean {
  return pending;
}

/** Root-element marker written on the prerendered 404 page. */
export const notFoundMarker = "404";

/**
 * Whether the prerendered markup in the root element can be hydrated for the
 * current address. The marker is the page the HTML was rendered for. If the
 * server sent a different page (a preview server's fallback, a 404 file), the
 * app renders from scratch instead of hydrating mismatched markup.
 */
export function canHydrate(marker: string | undefined, pathname: string): boolean {
  if (!marker) return false;
  const current = normalizePath(pathname);
  if (marker === notFoundMarker) {
    return !publicRoutes.some((route) => route.path === current);
  }
  return marker === current;
}