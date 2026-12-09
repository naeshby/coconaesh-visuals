import { describe, expect, it } from "vitest";
import { defaultImageProcessingConfig } from "./image-processing.config.js";
import { createTextWatermarkRenderer } from "./text-watermark-renderer.js";

describe("the default watermark", () => {
  it("builds a renderer from the defaults alone, with no overrides", () => {
    expect(() => createTextWatermarkRenderer(defaultImageProcessingConfig.watermark)).not.toThrow();
  });

  it("renders an overlay with the default font", async () => {
    const renderer = createTextWatermarkRenderer(defaultImageProcessingConfig.watermark);
    const overlay = await renderer.render({ width: 1600, height: 1067 });
    expect(overlay.input.length).toBeGreaterThan(0);
    expect(overlay.left).toBeGreaterThan(0);
    expect(overlay.top).toBeGreaterThan(0);
  });
});