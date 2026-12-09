import { describe, expect, it } from "vitest";
import { defaultImageProcessingConfig } from "./image-processing.config.js";
import { applySharpRuntimeSettings } from "./sharp-runtime.js";

describe("applySharpRuntimeSettings", () => {
  it("applies the configured thread count to Sharp", () => {
    const { threads } = applySharpRuntimeSettings(defaultImageProcessingConfig.runtime);

    expect(threads).toBe(2);
  });
});