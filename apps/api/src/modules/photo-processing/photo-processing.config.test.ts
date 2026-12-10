import { describe, expect, it } from "vitest";
import {
  defaultPhotoProcessingConfig,
  resolvePhotoProcessingConfig,
} from "./photo-processing.config.js";

describe("default processing configuration", () => {
  it("allows 3 attempts and treats work as stale after 10 minutes", () => {
    expect(defaultPhotoProcessingConfig).toEqual({ maxAttempts: 3, staleAfterMinutes: 10 });
  });
});

describe("resolvePhotoProcessingConfig", () => {
  it("returns the defaults when nothing is overridden", () => {
    expect(resolvePhotoProcessingConfig()).toEqual(defaultPhotoProcessingConfig);
  });

  it("applies an override and leaves the rest alone", () => {
    expect(resolvePhotoProcessingConfig({ maxAttempts: 5 })).toEqual({
      maxAttempts: 5,
      staleAfterMinutes: 10,
    });
  });

  it("ignores overrides that are undefined", () => {
    expect(resolvePhotoProcessingConfig({ maxAttempts: undefined })).toEqual(defaultPhotoProcessingConfig);
  });

  it.each([
    ["zero attempts", { maxAttempts: 0 }],
    ["more than 10 attempts", { maxAttempts: 11 }],
    ["a fractional number of attempts", { maxAttempts: 2.5 }],
    ["a stale threshold of zero minutes", { staleAfterMinutes: 0 }],
    ["a stale threshold above a day", { staleAfterMinutes: 1441 }],
    ["a stale threshold given as text", { staleAfterMinutes: "10" }],
  ])("refuses %s", (_label, overrides) => {
    expect(() => resolvePhotoProcessingConfig(overrides as never)).toThrow();
  });

  it("refuses an unknown setting", () => {
    expect(() => resolvePhotoProcessingConfig({ retries: 5 } as never)).toThrow();
  });

  it("does not change the defaults", () => {
    const before = structuredClone(defaultPhotoProcessingConfig);
    resolvePhotoProcessingConfig({ maxAttempts: 7, staleAfterMinutes: 30 });
    expect(defaultPhotoProcessingConfig).toEqual(before);
  });
});
