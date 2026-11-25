import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { serviceCategories } from "../features/home/serviceCategories";
import HomePage from "./HomePage";

afterEach(cleanup);

function renderHome() {
  render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  );
}

describe("HomePage", () => {
  it("has exactly one h1", () => {
    renderHome();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("presents the sections in order with h2 headings", () => {
    renderHome();
    const titles = screen
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent);
    expect(titles).toEqual([
      "Introduction",
      "Featured collections",
      "Services",
      "Selected work",
      "Testimonials",
      "Instagram",
      "Book a session",
    ]);
  });

  it("lists the seven specified service categories", () => {
    renderHome();
    const services = screen.getByRole("region", { name: "Services" });
    const items = within(services)
      .getAllByRole("listitem")
      .map((item) => item.textContent?.replace(/^\d{2}/, "").trim());
    expect(items).toEqual([...serviceCategories]);
  });

  it("labels placeholders and links to the Instagram account", () => {
    renderHome();
    expect(screen.getAllByText("Copy to be supplied").length).toBeGreaterThan(0);

    const instagram = screen.getByRole("region", { name: "Instagram" });
    const link = within(instagram).getByRole("link", {
      name: /@coconaesh\.visuals/,
    });
    expect(link.getAttribute("href")).toBe(
      "https://www.instagram.com/coconaesh.visuals/",
    );
    expect(link.getAttribute("rel")).toContain("noopener");
  });
});