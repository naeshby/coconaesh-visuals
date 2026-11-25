import { cleanup, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { publicRoutes } from "../../config/routes";
import { siteUrl } from "../../config/seo";
import Seo from "./Seo";

afterEach(cleanup);

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Seo />
    </MemoryRouter>,
  );
}

function headContent(selector: string, attribute: string) {
  return document.head.querySelector(selector)?.getAttribute(attribute);
}

describe("Seo", () => {
  it("renders description, robots, canonical and Open Graph tags for a known page", () => {
    renderAt("/about");
    const about = publicRoutes.find((route) => route.path === "/about");

    expect(headContent('meta[name="description"]', "content")).toBe(
      about?.description,
    );
    expect(["index, follow", "noindex, nofollow"]).toContain(
      headContent('meta[name="robots"]', "content"),
    );
    expect(headContent('link[rel="canonical"]', "href")).toBe(
      `${siteUrl}/about`,
    );
    expect(headContent('meta[property="og:title"]', "content")).toBe(
      "About · CocoNaesh Visuals",
    );
    expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(
      1,
    );
  });

  it("marks unknown pages noindex with no canonical link", () => {
    renderAt("/nowhere");

    expect(headContent('meta[name="robots"]', "content")).toBe(
      "noindex, nofollow",
    );
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
  });

  it("adds structured data on the home page only", () => {
    renderAt("/");
    const script = document.querySelector('script[type="application/ld+json"]');
    expect(script).not.toBeNull();
    const data = JSON.parse(script?.textContent ?? "{}");
    expect(data["@graph"]).toHaveLength(2);

    cleanup();
    renderAt("/about");
    expect(
      document.querySelector('script[type="application/ld+json"]'),
    ).toBeNull();
  });

  it("replaces tags written into prerendered HTML instead of duplicating them", () => {
    const prerendered = document.createElement("meta");
    prerendered.setAttribute("name", "description");
    prerendered.setAttribute("content", "Prerendered copy");
    prerendered.setAttribute("data-prerendered", "seo");
    document.head.appendChild(prerendered);

    renderAt("/about");

    const found = document.head.querySelectorAll('meta[name="description"]');
    expect(found).toHaveLength(1);
    expect(found[0]?.getAttribute("content")).not.toBe("Prerendered copy");
  });
});