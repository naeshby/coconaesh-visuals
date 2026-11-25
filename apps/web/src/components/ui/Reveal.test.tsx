import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Reveal from "./Reveal";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/**
 * Note: the motion library reads the reduced-motion preference once, the
 * first time it is asked. The reduced-motion test therefore comes first.
 */
describe("Reveal", () => {
  it("renders static content when the visitor prefers reduced motion", () => {
    // Provide IntersectionObserver so only the reduced-motion check can
    // explain a static result.
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
    }));

    render(<Reveal>Visible content</Reveal>);

    const content = screen.getByText("Visible content");
    expect(content.getAttribute("style") ?? "").not.toContain("opacity");
  });

  it("renders its content when IntersectionObserver is unavailable", () => {
    render(<Reveal>Fallback content</Reveal>);

    const content = screen.getByText("Fallback content");
    expect(content).toBeTruthy();
    expect(content.getAttribute("style") ?? "").not.toContain("opacity");
  });
});