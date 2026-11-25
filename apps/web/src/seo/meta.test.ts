import { describe, expect, it } from "vitest";
import {
  buildPageMeta,
  type HeadTag,
  type PageSeo,
  type SeoContext,
} from "./meta";

const about: PageSeo = {
  path: "/about",
  title: "About",
  description: "About description.",
  indexable: true,
};

function metaContent(tags: readonly HeadTag[], key: string) {
  for (const tag of tags) {
    if (tag.kind === "meta" && (tag.name === key || tag.property === key)) {
      return tag.content;
    }
  }
  return undefined;
}

function canonical(tags: readonly HeadTag[]) {
  for (const tag of tags) {
    if (tag.kind === "link" && tag.rel === "canonical") return tag.href;
  }
  return undefined;
}

const off: SeoContext = { siteUrl: "https://example.com", allowIndexing: false };
const on: SeoContext = { siteUrl: "https://example.com", allowIndexing: true };

describe("buildPageMeta", () => {
  it("marks pages noindex until indexing is allowed", () => {
    expect(metaContent(buildPageMeta(about, off), "robots")).toBe(
      "noindex, nofollow",
    );
  });

  it("allows indexing for indexable pages when enabled", () => {
    expect(metaContent(buildPageMeta(about, on), "robots")).toBe(
      "index, follow",
    );
  });

  it("adds canonical and Open Graph values for indexable pages", () => {
    const tags = buildPageMeta(about, off);
    expect(canonical(tags)).toBe("https://example.com/about");
    expect(metaContent(tags, "og:url")).toBe("https://example.com/about");
    expect(metaContent(tags, "og:title")).toBe("About · CocoNaesh Visuals");
    expect(metaContent(tags, "description")).toBe("About description.");

    const home = buildPageMeta(
      { path: "/", description: "Home.", indexable: true },
      off,
    );
    expect(canonical(home)).toBe("https://example.com/");
  });

  it("never indexes or canonicalises a non-indexable page, even when enabled", () => {
    const tags = buildPageMeta(
      { path: "/nowhere", description: "Missing.", indexable: false },
      on,
    );
    expect(metaContent(tags, "robots")).toBe("noindex, nofollow");
    expect(canonical(tags)).toBeUndefined();
    expect(metaContent(tags, "og:url")).toBeUndefined();
  });
});