import { describe, expect, it } from "vitest";
import { escapeHtml, headTagToHtml, injectPage } from "./html";

const template = `<!doctype html>
<html lang="en">
  <head>
    <title>CocoNaesh Visuals</title>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

describe("escapeHtml", () => {
  it("escapes characters that are special in HTML", () => {
    expect(escapeHtml(`<a href="x">Tom & 'Jerry'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;",
    );
  });
});

describe("headTagToHtml", () => {
  it("writes head tags marked as prerendered", () => {
    expect(
      headTagToHtml({ kind: "meta", name: "description", content: "A & B" }),
    ).toBe('<meta name="description" content="A &amp; B" data-prerendered="seo" />');
    expect(
      headTagToHtml({ kind: "meta", property: "og:title", content: "Title" }),
    ).toBe('<meta property="og:title" content="Title" data-prerendered="seo" />');
    expect(
      headTagToHtml({ kind: "link", rel: "canonical", href: "https://x.test/" }),
    ).toBe('<link rel="canonical" href="https://x.test/" data-prerendered="seo" />');
  });
});

describe("injectPage", () => {
  const page = {
    title: "About · CocoNaesh Visuals",
    headTags: '<meta name="x" content="y" />',
    body: "<h1>About</h1>",
    marker: "/about",
  };

  it("fills the title, head and root of the template", () => {
    const html = injectPage(template, page);
    expect(html).toContain("<title>About · CocoNaesh Visuals</title>");
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(html).toContain('<meta name="x" content="y" />');
    expect(html).toContain(
      '<div id="root" data-prerender="/about"><h1>About</h1></div>',
    );
  });

  it("refuses a template that was already prerendered", () => {
    const once = injectPage(template, page);
    expect(() => injectPage(once, page)).toThrow(/expected exactly one/);
  });
});