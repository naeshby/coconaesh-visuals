import { describe, expect, it } from "vitest";
import { defaultImageProcessingConfig, type WatermarkConfig } from "./image-processing.config.js";
import { computeWatermarkProfile } from "./watermark-profile.js";

const config = defaultImageProcessingConfig.watermark;

describe("computeWatermarkProfile", () => {
  it("is stable: the same settings give the same profile", () => {
    expect(computeWatermarkProfile(config)).toBe(computeWatermarkProfile({ ...config }));
  });

  it("does not depend on the order the settings were written in", () => {
    const reversed = Object.fromEntries(Object.entries(config).reverse()) as WatermarkConfig;

    expect(computeWatermarkProfile(reversed)).toBe(computeWatermarkProfile(config));
  });

  it("looks like text-<12 hex characters>", () => {
    expect(computeWatermarkProfile(config)).toMatch(/^text-[0-9a-f]{12}$/);
  });

  it("changes when any setting changes", () => {
    const base = computeWatermarkProfile(config);
    const changes: Array<Partial<WatermarkConfig>> = [
      { text: "Other" },
      { fontFamily: "Georgia" },
      { fontStyle: "normal" },
      { fontFile: "assets/fonts/other.ttf" },
      { colour: "#ffffff" },
      { opacity: 0.5 },
      { shadow: { ...config.shadow, opacity: 0.1 } },
      { sizeRatio: 0.04 },
      { minTextHeightPx: 12 },
      { marginRatio: 0.05 },
      { position: "bottom-left" },
      { letterSpacingEm: 0.1 },
    ];

    for (const change of changes) {
      expect(computeWatermarkProfile({ ...config, ...change })).not.toBe(base);
    }
  });
});