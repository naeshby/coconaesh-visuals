import { PHOTO_DERIVATIVE_VARIANTS } from "@coconaesh/types";
import { describe, expect, it } from "vitest";
import {
  isWatermarkedVariant,
  resolveImageProcessingConfig,
  type DerivativeSpec,
  type ImageProcessingConfig,
  type WatermarkConfig,
} from "./image-processing.config.js";
import { PIPELINE_BEHAVIOUR } from "./pipeline-version.js";
import { PROCESSING_PROFILE_PATTERN, computeProcessingProfile } from "./processing-profile.js";

const base = resolveImageProcessingConfig();

const AVIF: DerivativeSpec = { variant: "WATERMARKED_THUMBNAIL", format: "AVIF", longEdge: 480 };
const WEBP: DerivativeSpec = { variant: "WATERMARKED_THUMBNAIL", format: "WEBP", longEdge: 480 };
const JPEG: DerivativeSpec = { variant: "WATERMARKED_LARGE", format: "JPEG", longEdge: 2560 };

const baseAvif = computeProcessingProfile(AVIF, base);

describe("computeProcessingProfile", () => {
  it("is pp1- followed by 32 hex characters", () => {
    expect(baseAvif).toMatch(PROCESSING_PROFILE_PATTERN);
    expect(baseAvif).toHaveLength(36);
  });

  it("is deterministic, also for an equal copy of the configuration", () => {
    const copy = JSON.parse(JSON.stringify(base)) as ImageProcessingConfig;
    expect(computeProcessingProfile(AVIF, base)).toBe(baseAvif);
    expect(computeProcessingProfile({ ...AVIF }, copy)).toBe(baseAvif);
  });

  it("does not depend on the order of keys in the configuration", () => {
    const reversed = <T extends object>(value: T): T =>
      Object.fromEntries(Object.entries(value).reverse()) as T;
    const shuffled = {
      watermark: reversed(base.watermark) as WatermarkConfig,
      encoding: reversed(base.encoding),
    };
    expect(computeProcessingProfile(AVIF, shuffled)).toBe(baseAvif);
  });

  it.each<[string, DerivativeSpec, ImageProcessingConfig]>([
    ["the long edge", { ...AVIF, longEdge: 481 }, base],
    ["the variant", { ...AVIF, variant: "WATERMARKED_DISPLAY" }, base],
    ["the format", { ...AVIF, format: "WEBP" }, base],
    ["the AVIF quality", AVIF, resolveImageProcessingConfig({ encoding: { avif: { quality: 50 } } })],
    ["the AVIF effort", AVIF, resolveImageProcessingConfig({ encoding: { avif: { effort: 4 } } })],
    ["the watermark text", AVIF, resolveImageProcessingConfig({ watermark: { text: "Other" } })],
    ["the watermark opacity", AVIF, resolveImageProcessingConfig({ watermark: { opacity: 0.5 } })],
    ["the watermark colour", AVIF, resolveImageProcessingConfig({ watermark: { colour: "#ffffff" } })],
    [
      "the watermark font file",
      AVIF,
      resolveImageProcessingConfig({ watermark: { fontFile: "assets/fonts/Fraunces_72pt-Italic.ttf" } }),
    ],
  ])("changes when %s changes", (_name, spec, config) => {
    expect(computeProcessingProfile(spec, config)).not.toBe(baseAvif);
  });

  it.each<[string, DerivativeSpec, ImageProcessingConfig]>([
    ["the WebP quality, for an AVIF file", AVIF, resolveImageProcessingConfig({ encoding: { webp: { quality: 60 } } })],
    ["the JPEG quality, for an AVIF file", AVIF, resolveImageProcessingConfig({ encoding: { jpeg: { quality: 70 } } })],
    ["the AVIF quality, for a WebP file", WEBP, resolveImageProcessingConfig({ encoding: { avif: { quality: 50 } } })],
    ["the AVIF effort, for a WebP file", WEBP, resolveImageProcessingConfig({ encoding: { avif: { effort: 5 } } })],
    ["the WebP quality, for a JPEG file", JPEG, resolveImageProcessingConfig({ encoding: { webp: { quality: 60 } } })],
  ])("does not change when %s changes", (_name, spec, config) => {
    expect(computeProcessingProfile(spec, config)).toBe(computeProcessingProfile(spec, base));
  });

  it("changes for a JPEG file when the JPEG quality changes", () => {
    const other = resolveImageProcessingConfig({ encoding: { jpeg: { quality: 70 } } });
    expect(computeProcessingProfile(JPEG, other)).not.toBe(computeProcessingProfile(JPEG, base));
  });

  it("changes when the pipeline version changes", () => {
    expect(computeProcessingProfile(AVIF, base, { pipelineVersion: 2 })).not.toBe(baseAvif);
  });

  it("changes when the behaviour constant changes", () => {
    const behaviour = { ...PIPELINE_BEHAVIOUR, colourSpace: "p3" };
    expect(computeProcessingProfile(AVIF, base, { behaviour })).not.toBe(baseAvif);
  });

  it("ignores the watermark for a variant that is not watermarked", () => {
    const plain = PHOTO_DERIVATIVE_VARIANTS.find((variant) => !isWatermarkedVariant(variant));
    expect(plain).toBeDefined();
    if (plain === undefined) return;
    const spec: DerivativeSpec = { variant: plain, format: "WEBP", longEdge: 1600 };
    const other = resolveImageProcessingConfig({ watermark: { text: "Other" } });
    expect(computeProcessingProfile(spec, other)).toBe(computeProcessingProfile(spec, base));
  });

  it("gives every entry of the default matrix a different profile", () => {
    const profiles = base.publicDerivatives.map((spec) => computeProcessingProfile(spec, base));
    expect(new Set(profiles).size).toBe(base.publicDerivatives.length);
  });
});