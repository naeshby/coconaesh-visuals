import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import App from "../App";
import { serviceCategories } from "../features/home/serviceCategories";

afterEach(cleanup);

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe("inner pages", () => {
  it("renders exactly one h1 for each page", () => {
    const pages = [
      ["/about", "About"],
      ["/services", "Services"],
      ["/contact", "Contact"],
      ["/booking", "Booking"],
      ["/privacy", "Privacy policy"],
      ["/terms", "Terms and conditions"],
    ] as const;

    for (const [path, title] of pages) {
      renderAt(path);
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      expect(
        screen.getByRole("heading", { level: 1, name: title }),
      ).toBeTruthy();
      cleanup();
    }
  });

  it("lists the seven specified service categories as headings", () => {
    renderAt("/services");
    for (const name of serviceCategories) {
      expect(screen.getByRole("heading", { level: 3, name })).toBeTruthy();
    }
    expect(serviceCategories).toHaveLength(7);
  });

  it("does not present a working form on the contact or booking pages", () => {
    for (const path of ["/contact", "/booking"]) {
      renderAt(path);
      expect(screen.getByText("Not yet functional")).toBeTruthy();
      expect(screen.queryByRole("textbox")).toBeNull();
      cleanup();
    }
  });

  it("outlines the privacy policy sections without legal text", () => {
    renderAt("/privacy");
    expect(screen.getByText("Outline only")).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(6);
    expect(
      screen.getByRole("heading", { level: 2, name: /Retention/ }),
    ).toBeTruthy();
  });

  it("outlines the terms sections without legal text", () => {
    renderAt("/terms");
    expect(screen.getByText("Outline only")).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(7);
    expect(
      screen.getByRole("heading", { level: 2, name: /Liability/ }),
    ).toBeTruthy();
  });
});