import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { beginHydration, endHydration } from "../../lib/hydration";
import Reveal from "./Reveal";

class FakeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", FakeObserver);
});

afterEach(() => {
  cleanup();
  endHydration();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stubPosition(top: number, bottom: number) {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    top,
    bottom,
    left: 0,
    right: 0,
    width: 0,
    height: bottom - top,
    x: 0,
    y: top,
    toJSON: () => ({}),
  } as DOMRect);
}

function marker(text: string) {
  return screen.getByText(text).getAttribute("data-reveal");
}

describe("Reveal and hydration", () => {
  it("animates from the start when there is no prerendered HTML", () => {
    render(<Reveal>Client only</Reveal>);
    expect(marker("Client only")).toBe("animate");
  });

  it("stays static when hydrating an element that is already in view", () => {
    beginHydration();
    stubPosition(100, 300);
    render(<Reveal>In view</Reveal>);
    expect(marker("In view")).toBeNull();
  });

  it("upgrades a hydrated element below the fold to the animated version", () => {
    beginHydration();
    stubPosition(2000, 2200);
    render(<Reveal>Below the fold</Reveal>);
    expect(marker("Below the fold")).toBe("animate");
  });

  it("animates elements that mount after hydration has finished", () => {
    beginHydration();
    endHydration();
    render(<Reveal>Later</Reveal>);
    expect(marker("Later")).toBe("animate");
  });
});