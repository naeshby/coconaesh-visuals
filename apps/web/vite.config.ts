import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { publicRoutes } from "./src/config/routes";
import { buildRobots, buildSitemap } from "./src/seo/files";
import { isLocalSiteUrl, normalizeSiteUrl } from "./src/seo/site-url";

/**
 * Production builds must not contain the development-only pages
 * (src/pages/dev/*). The `import.meta.env.DEV` check in App.tsx hides the
 * routes, and this plugin is a second line of defence: it swaps their source
 * for an empty stub at build time, so their code can never ship.
 */
function excludeDevPages(): Plugin {
  return {
    name: "coconaesh:exclude-dev-pages",
    apply: "build",
    enforce: "pre",
    load(id) {
      if (id.replaceAll("\\", "/").includes("/src/pages/dev/")) {
        return "export default function DevPageExcluded() { return null; }";
      }
      return null;
    },
  };
}

/**
 * Writes sitemap.xml and robots.txt into the build output. Indexing stays
 * off (robots.txt disallows everything) until VITE_ALLOW_INDEXING is "true".
 * The build fails if indexing is switched on while the site URL is localhost.
 */
function seoFiles(): Plugin {
  let rawSiteUrl = "";
  let siteUrl = "";
  let allowIndexing = false;

  return {
    name: "coconaesh:seo-files",
    apply: "build",
    configResolved(config) {
      rawSiteUrl = String(config.env.VITE_SITE_URL ?? "").trim();
      siteUrl = normalizeSiteUrl(rawSiteUrl);
      allowIndexing = config.env.VITE_ALLOW_INDEXING === "true";
    },
    generateBundle() {
      if (rawSiteUrl === "") {
        this.warn(
          "VITE_SITE_URL is not set. The sitemap and canonical URLs use the local default.",
        );
      }
      if (allowIndexing && isLocalSiteUrl(siteUrl)) {
        this.error(
          "VITE_ALLOW_INDEXING is true but VITE_SITE_URL points to localhost. Set the real site URL before launch.",
        );
      }

      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source: buildSitemap(
          siteUrl,
          publicRoutes.map((route) => route.path),
        ),
      });
      this.emitFile({
        type: "asset",
        fileName: "robots.txt",
        source: buildRobots(siteUrl, allowIndexing),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), excludeDevPages(), seoFiles()],
  // Read VITE_* variables from the single root .env (relative to apps/web).
  envDir: "../..",
  server: {
    host: "localhost",
    port: 5173,
    // The API only allows http://localhost:5173 through CORS.
    // Fail loudly if the port is taken instead of moving to another one.
    strictPort: true,
  },
  // Used only by the server build (vite build --ssr). Bundles the motion
  // packages into the server entry so Node does not have to import them
  // directly when the prerender script runs.
  ssr: {
    noExternal: ["motion", "framer-motion", "motion-dom", "motion-utils"],
  },
});