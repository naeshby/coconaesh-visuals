import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import App from "./App";
import { publicRoutes } from "./config/routes";
import { allowIndexing, siteUrl } from "./config/seo";
import { notFoundMarker } from "./lib/hydration";
import { headTagToHtml, injectPage } from "./seo/html";
import { buildPageMeta, formatPageTitle } from "./seo/meta";
import { getPageSeo } from "./seo/page-seo";

// Server entry for the build-time prerender. scripts/prerender.mjs imports
// the compiled bundle and calls renderPage for each path below.

/** Every public page that gets its own static HTML file. */
export const prerenderPaths: readonly string[] = publicRoutes.map(
  (route) => route.path,
);

/** A path that no route matches, used to render dist/404.html. */
export const notFoundPath = "/__not-found__";

/** Renders the application markup for a URL path. */
export function render(url: string): string {
  return renderToString(
    <StaticRouter location={url}>
      <App />
    </StaticRouter>,
  );
}

/** Renders a complete HTML page by filling the built index.html template. */
export function renderPage(url: string, template: string): string {
  const page = getPageSeo(url);
  const headTags = buildPageMeta(page, { siteUrl, allowIndexing })
    .map(headTagToHtml)
    .join("\n    ");

  return injectPage(template, {
    title: formatPageTitle(page.title),
    headTags,
    body: render(url),
    marker: page.indexable ? page.path : notFoundMarker,
  });
}