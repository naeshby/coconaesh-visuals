import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ImageFrame from "./ImageFrame";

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
  vi.unstubAllGlobals();
});

function frame() {
  return screen.getByText("Photograph placeholder").parentElement;
}

describe("ImageFrame", () => {
  it("renders a plain frame when reveal is off", () => {
    render(<ImageFrame alt="Test frame" />);
    expect(frame()?.getAttribute("data-reveal")).toBeNull();
  });

  it("animates a revealed frame when there is no prerendered HTML", () => {
    render(<ImageFrame alt="Test frame" reveal />);
    expect(frame()?.getAttribute("data-reveal")).toBe("animate");
  });
});