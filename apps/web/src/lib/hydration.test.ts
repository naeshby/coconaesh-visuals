import { afterEach, describe, expect, it } from "vitest";
import {
  beginHydration,
  canHydrate,
  endHydration,
  isHydrating,
  notFoundMarker,
} from "./hydration";

afterEach(endHydration);

describe("hydration flag", () => {
  it("is off by default and follows begin and end", () => {
    expect(isHydrating()).toBe(false);
    beginHydration();
    expect(isHydrating()).toBe(true);
    endHydration();
    expect(isHydrating()).toBe(false);
  });
});

describe("canHydrate", () => {
  it("never hydrates without a prerender marker", () => {
    expect(canHydrate(undefined, "/about")).toBe(false);
  });

  it("hydrates only when the prerendered page matches the address", () => {
    expect(canHydrate("/about", "/about")).toBe(true);
    expect(canHydrate("/about", "/about/")).toBe(true);
    expect(canHydrate("/", "/about")).toBe(false);
  });

  it("hydrates a prerendered 404 page only for addresses that are not real pages", () => {
    expect(canHydrate(notFoundMarker, "/no-such-page")).toBe(true);
    expect(canHydrate(notFoundMarker, "/about")).toBe(false);
  });
});