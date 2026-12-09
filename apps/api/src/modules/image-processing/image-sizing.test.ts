import { describe, expect, it } from "vitest";
import { defaultImageProcessingConfig } from "./image-processing.config.js";
import {
  fitWithin,
  orientedDimensions,
  planDerivatives,
  watermarkMetrics,
} from "./image-sizing.js";

describe("fitWithin", () => {
  it("scales a landscape image to each target long edge", () => {
    const source = { width: 6000, height: 4000 };

    expect(fitWithin(source, 480)).toEqual({ width: 480, height: 320 });
    expect(fitWithin(source, 1600)).toEqual({ width: 1600, height: 1067 });
    expect(fitWithin(source, 2560)).toEqual({ width: 2560, height: 1707 });
  });

  it("scales a portrait image by its height", () => {
    expect(fitWithin({ width: 4000, height: 6000 }, 480)).toEqual({ width: 320, height: 480 });
  });

  it("scales a square image", () => {
    expect(fitWithin({ width: 5000, height: 5000 }, 480)).toEqual({ width: 480, height: 480 });
  });

  it("scales a panorama", () => {
    expect(fitWithin({ width: 12000, height: 2000 }, 480)).toEqual({ width: 480, height: 80 });
  });

  it("never enlarges an image", () => {
    expect(fitWithin({ width: 300, height: 200 }, 480)).toEqual({ width: 300, height: 200 });
    expect(fitWithin({ width: 480, height: 320 }, 480)).toEqual({ width: 480, height: 320 });
  });

  it("keeps at least one pixel on the short side of an extreme image", () => {
    expect(fitWithin({ width: 20000, height: 10 }, 480)).toEqual({ width: 480, height: 1 });
  });

  it("rejects dimensions that are not positive whole numbers", () => {
    expect(() => fitWithin({ width: 0, height: 10 }, 480)).toThrow(RangeError);
    expect(() => fitWithin({ width: 1.5, height: 10 }, 480)).toThrow(RangeError);
    expect(() => fitWithin({ width: -5, height: 10 }, 480)).toThrow(RangeError);
    expect(() => fitWithin({ width: 100, height: 100 }, 0)).toThrow(RangeError);
    expect(() => fitWithin({ width: 100, height: 100 }, 1.5)).toThrow(RangeError);
  });
});

describe("orientedDimensions", () => {
  it.each([
    [1, false],
    [2, false],
    [3, false],
    [4, false],
    [5, true],
    [6, true],
    [7, true],
    [8, true],
  ])("EXIF orientation %i swaps width and height: %s", (orientation, swaps) => {
    expect(orientedDimensions(6000, 4000, orientation)).toEqual(
      swaps ? { width: 4000, height: 6000 } : { width: 6000, height: 4000 },
    );
  });

  it("treats a missing orientation as 1", () => {
    expect(orientedDimensions(6000, 4000)).toEqual({ width: 6000, height: 4000 });
    expect(orientedDimensions(6000, 4000, undefined)).toEqual({ width: 6000, height: 4000 });
  });

  it("rejects an orientation outside 1 to 8 and bad dimensions", () => {
    expect(() => orientedDimensions(6000, 4000, 0)).toThrow(RangeError);
    expect(() => orientedDimensions(6000, 4000, 9)).toThrow(RangeError);
    expect(() => orientedDimensions(6000, 4000, 2.5)).toThrow(RangeError);
    expect(() => orientedDimensions(0, 4000, 1)).toThrow(RangeError);
  });
});

describe("planDerivatives", () => {
  const specs = defaultImageProcessingConfig.publicDerivatives;

  it("plans the five approved files for a typical 24 megapixel photograph", () => {
    const plan = planDerivatives({ width: 6000, height: 4000 }, specs);

    expect(plan.map((p) => [p.variant, p.format, p.width, p.height, p.upscaleAvoided])).toEqual([
      ["WATERMARKED_THUMBNAIL", "AVIF", 480, 320, false],
      ["WATERMARKED_THUMBNAIL", "WEBP", 480, 320, false],
      ["WATERMARKED_DISPLAY", "AVIF", 1600, 1067, false],
      ["WATERMARKED_DISPLAY", "WEBP", 1600, 1067, false],
      ["WATERMARKED_LARGE", "WEBP", 2560, 1707, false],
    ]);
    expect(plan.every((p) => p.watermarked)).toBe(true);
  });

  it("keeps a small image at its own size and says so", () => {
    const plan = planDerivatives({ width: 1000, height: 667 }, specs);

    expect(plan[0]).toMatchObject({ width: 480, height: 320, upscaleAvoided: false });
    for (const p of plan.slice(2)) {
      expect(p).toMatchObject({ width: 1000, height: 667, upscaleAvoided: true });
    }
  });

  it("plans from the displayed size, so an image stored sideways comes out upright", () => {
    const upright = orientedDimensions(6000, 4000, 6);
    const plan = planDerivatives(upright, specs);

    expect(plan[0]).toMatchObject({ width: 320, height: 480 });
    expect(plan[2]).toMatchObject({ width: 1067, height: 1600 });
  });
});

describe("watermarkMetrics", () => {
  const watermark = defaultImageProcessingConfig.watermark;

  it("sizes the text and margin as a share of the long edge", () => {
    expect(watermarkMetrics({ width: 480, height: 320 }, watermark)).toEqual({
      textHeightPx: 14,
      marginPx: 14,
    });
    expect(watermarkMetrics({ width: 2560, height: 1707 }, watermark)).toEqual({
      textHeightPx: 77,
      marginPx: 77,
    });
  });

  it("never lets the text fall below the minimum height", () => {
    expect(watermarkMetrics({ width: 100, height: 100 }, watermark)).toEqual({
      textHeightPx: 10,
      marginPx: 3,
    });
  });

  it("uses the long edge for a portrait image", () => {
    expect(watermarkMetrics({ width: 320, height: 480 }, watermark)).toEqual({
      textHeightPx: 14,
      marginPx: 14,
    });
  });
});