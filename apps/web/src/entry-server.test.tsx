import { act } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { siteUrl } from "./config/seo";
import { notFoundPath, prerenderPaths, render, renderPage } from "./entry-server";
import { beginHydration, endHydration } from "./lib/hydration";

afterEach(() => {
  endHydration();
  vi.restoreAllMocks();
});

const template = `<!doctype html>
<html lang="en">
  <head>
    <title>CocoNaesh Visuals</title>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

describe("server entry", () => {
  it("renders exactly one h1 for every prerendered page and the 404 page", () => {
    for (const path of [...prerenderPaths, notFoundPath]) {
      expect((render(path).match(/<h1/g) ?? []).length).toBe(1);
    }
  });

  it("writes the title, canonical link and root marker into the template", () => {
    const html = renderPage("/about", template);
    expect(html).toContain("<title>About · CocoNaesh Visuals</title>");
    expect(html).toContain(
      `<link rel="canonical" href="${siteUrl}/about" data-prerendered="seo" />`,
    );
    expect(html).toContain('<div id="root" data-prerender="/about">');
  });

  it("marks the 404 page noindex with no canonical link", () => {
    const html = renderPage(notFoundPath, template);
    expect(html).toContain('data-prerender="404"');
    expect(html).toContain('content="noindex, nofollow"');
    expect(html).not.toContain('rel="canonical"');
  });

  it("hydrates prerendered markup without hydration errors", async () => {
    for (const path of ["/", "/about", "/services"]) {
      const container = document.createElement("div");
      document.body.appendChild(container);
      container.innerHTML = render(path);

      const problems: string[] = [];
      const spy = vi
        .spyOn(console, "error")
        .mockImplementation((...args: unknown[]) => {
          problems.push(args.map(String).join(" "));
        });

      beginHydration();
      let root: Root | undefined;
      await act(async () => {
        root = hydrateRoot(
          container,
          <MemoryRouter initialEntries={[path]}>
            <App />
          </MemoryRouter>,
          {
            onRecoverableError: (error) => {
              problems.push(String(error));
            },
          },
        );
      });
      endHydration();
      await act(async () => {
        root?.unmount();
      });
      spy.mockRestore();
      container.remove();

      expect(problems.filter((message) => /hydrat/i.test(message))).toEqual([]);
    }
  });
});