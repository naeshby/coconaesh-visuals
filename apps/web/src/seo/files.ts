import { absoluteUrl } from "./site-url";

// Pure builders for the files written at build time (see vite.config.ts).

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildSitemap(siteUrl: string, paths: readonly string[]): string {
  const entries = paths
    .map(
      (path) =>
        `  <url>\n    <loc>${escapeXml(absoluteUrl(siteUrl, path))}</loc>\n  </url>`,
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

export function buildRobots(siteUrl: string, allowIndexing: boolean): string {
  if (!allowIndexing) {
    return "User-agent: *\nDisallow: /\n";
  }
  return `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`;
}