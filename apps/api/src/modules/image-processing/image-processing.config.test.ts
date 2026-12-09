import { describe, expect, it } from "vitest";
import {
  defaultImageProcessingConfig,
  imageProcessingConfigSchema,
  isWatermarkedVariant,
  resolveImageProcessingConfig,
} from "./image-processing.config.js";

describe("default configuration", () => {
  it("matches the approved five-file matrix", () => {
    expect(defaultImageProcessingConfig.publicDerivatives).toEqual([
      { variant: "WATERMARKED_THUMBNAIL", format: "AVIF", longEdge: 480 },
      { variant: "WATERMARKED_THUMBNAIL", format: "WEBP", longEdge: 480 },
      { variant: "WATERMARKED_DISPLAY", format: "AVIF", longEdge: 1600 },
      { variant: "WATERMARKED_DISPLAY", format: "WEBP", longEdge: 1600 },
      { variant: "WATERMARKED_LARGE", format: "WEBP", longEdge: 2560 },
    ]);
  });

  it("matches the approved encoding, runtime and watermark settings", () => {
    const config = defaultImageProcessingConfig;
    expect(config.encoding.webp.quality).toBe(78);
    expect(config.encoding.avif).toMatchObject({ quality: 55, effort: 3 });
    expect(config.runtime).toEqual({
      photoConcurrency: 1,
      libvipsThreads: 2,
      cacheMemoryMb: 128,
      cacheItems: 50,
      cacheFiles: 0,
    });
    expect(config.watermark).toMatchObject({
      kind: "text",
      text: "CocoNaesh Visuals",
      fontFamily: "Fraunces 72pt SemiBold",
      fontStyle: "italic",
      fontFile: "assets/fonts/Fraunces_72pt-SemiBoldItalic.ttf",
      colour: "#f9dbbd",
      opacity: 0.85,
      sizeRatio: 0.03,
      marginRatio: 0.03,
      position: "bottom-right",
      shadow: { colour: "#450920", opacity: 0.4 },
    });
  });

  it("is itself valid", () => {
    expect(imageProcessingConfigSchema.safeParse(defaultImageProcessingConfig).success).toBe(true);
  });
});

describe("resolveImageProcessingConfig", () => {
  it("returns the defaults when nothing is overridden", () => {
    expect(resolveImageProcessingConfig()).toEqual(defaultImageProcessingConfig);
  });

  it("merges partial overrides and leaves everything else alone", () => {
    const config = resolveImageProcessingConfig({
      runtime: { libvipsThreads: 3 },
      watermark: { text: "Another name", opacity: 0.5 },
    });

    expect(config.runtime).toEqual({ ...defaultImageProcessingConfig.runtime, libvipsThreads: 3 });
    expect(config.watermark.text).toBe("Another name");
    expect(config.watermark.opacity).toBe(0.5);
    expect(config.watermark.colour).toBe("#f9dbbd");
    expect(config.encoding).toEqual(defaultImageProcessingConfig.encoding);
  });

  it("replaces the derivative list as a whole", () => {
    const config = resolveImageProcessingConfig({
      publicDerivatives: [{ variant: "WATERMARKED_DISPLAY", format: "WEBP", longEdge: 1200 }],
    });

    expect(config.publicDerivatives).toEqual([
      { variant: "WATERMARKED_DISPLAY", format: "WEBP", longEdge: 1200 },
    ]);
  });

  it("does not change the defaults", () => {
    const before = structuredClone(defaultImageProcessingConfig);

    resolveImageProcessingConfig({ runtime: { libvipsThreads: 4 }, watermark: { text: "X" } });

    expect(defaultImageProcessingConfig).toEqual(before);
  });

  it("refuses a public derivative that is not watermarked", () => {
    expect(() =>
      resolveImageProcessingConfig({
        publicDerivatives: [{ variant: "DISPLAY", format: "WEBP", longEdge: 1600 }],
      }),
    ).toThrow();
  });

  it("refuses the same variant and format twice", () => {
    expect(() =>
      resolveImageProcessingConfig({
        publicDerivatives: [
          { variant: "WATERMARKED_DISPLAY", format: "WEBP", longEdge: 1600 },
          { variant: "WATERMARKED_DISPLAY", format: "WEBP", longEdge: 1200 },
        ],
      }),
    ).toThrow();
  });

  it("refuses an empty derivative list", () => {
    expect(() => resolveImageProcessingConfig({ publicDerivatives: [] })).toThrow();
  });

  it.each([
    ["a long edge below 64", { publicDerivatives: [{ variant: "WATERMARKED_DISPLAY", format: "WEBP", longEdge: 10 }] }],
    ["an opacity above 1", { watermark: { opacity: 2 } }],
    ["a colour that is not hex", { watermark: { colour: "pink" } }],
    ["zero photographs at a time", { runtime: { photoConcurrency: 0 } }],
    ["zero libvips threads", { runtime: { libvipsThreads: 0 } }],
    ["an unknown watermark position", { watermark: { position: "middle" } }],
    ["a WebP quality of 0", { encoding: { webp: { quality: 0 } } }],
    ["an AVIF effort of 10", { encoding: { avif: { effort: 10 } } }],
  ])("refuses %s", (_label, overrides) => {
    expect(() => resolveImageProcessingConfig(overrides as never)).toThrow();
  });

  it("refuses unknown settings, at the top level and nested", () => {
    expect(() => resolveImageProcessingConfig({ unexpected: true } as never)).toThrow();
    expect(() => resolveImageProcessingConfig({ runtime: { nope: 1 } } as never)).toThrow();
  });

  it("refuses a key that could tamper with object prototypes", () => {
    const hostile = JSON.parse('{"runtime":{"__proto__":{"libvipsThreads":9}}}');

    expect(() => resolveImageProcessingConfig(hostile)).toThrow(TypeError);
  });
});

describe("isWatermarkedVariant", () => {
  it("is true only for WATERMARKED_* variants", () => {
    expect(isWatermarkedVariant("WATERMARKED_THUMBNAIL")).toBe(true);
    expect(isWatermarkedVariant("WATERMARKED_DISPLAY")).toBe(true);
    expect(isWatermarkedVariant("WATERMARKED_LARGE")).toBe(true);
    expect(isWatermarkedVariant("THUMBNAIL")).toBe(false);
    expect(isWatermarkedVariant("DISPLAY")).toBe(false);
    expect(isWatermarkedVariant("LARGE")).toBe(false);
  });
});