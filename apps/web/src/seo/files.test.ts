import { describe, expect, it } from "vitest";
import { buildRobots, buildSitemap } from "./files";
import { defaultSiteUrl, isLocalSiteUrl, normalizeSiteUrl } from "./site-url";

describe("buildSitemap", () => {
  it("lists absolute URLs for every path", () => {
    const xml = buildSitemap("https://example.com", ["/", "/about"]);
    expect(xml).toContain("<loc>https://example.com/</loc>");
    expect(xml).toContain("<loc>https://example.com/about</loc>");
  });

  it("escapes XML special characters", () => {
    const xml = buildSitemap("https://example.com/a&b", ["/about"]);
    expect(xml).toContain("https://example.com/a&amp;b/about");
  });
});

describe("buildRobots", () => {
  it("disallows everything and omits the sitemap while indexing is off", () => {
    const text = buildRobots("https://example.com", false);
    expect(text).toContain("Disallow: /");
    expect(text).not.toContain("Sitemap:");
  });

  it("allows crawling and references the sitemap when indexing is on", () => {
    const text = buildRobots("https://example.com", true);
    expect(text).toContain("Allow: /");
    expect(text).toContain("Sitemap: https://example.com/sitemap.xml");
  });
});

describe("site URL helpers", () => {
  it("trims trailing slashes and falls back to the local default", () => {
    expect(normalizeSiteUrl("https://example.com///")).toBe(
      "https://example.com",
    );
    expect(normalizeSiteUrl(undefined)).toBe(defaultSiteUrl);
    expect(normalizeSiteUrl("   ")).toBe(defaultSiteUrl);
  });

  it("recognises localhost addresses", () => {
    expect(isLocalSiteUrl("http://localhost:5173")).toBe(true);
    expect(isLocalSiteUrl("http://127.0.0.1:4173")).toBe(true);
    expect(isLocalSiteUrl("https://example.com")).toBe(false);
  });
});