import { describe, expect, it } from "vitest";
import { getPageSeo } from "./page-seo";

describe("getPageSeo", () => {
  it("returns a route table entry as an indexable page", () => {
    const page = getPageSeo("/about");
    expect(page.indexable).toBe(true);
    expect(page.title).toBe("About");
  });

  it("ignores trailing slashes and treats unknown paths as not indexable", () => {
    expect(getPageSeo("/about/").path).toBe("/about");
    expect(getPageSeo("/no-such-page").indexable).toBe(false);
  });
});