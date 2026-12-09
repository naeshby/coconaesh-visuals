import type { PhotoDerivativeFormat, PhotoDerivativeVariant } from "@coconaesh/types";
import {
  isWatermarkedVariant,
  type DerivativeSpec,
  type WatermarkConfig,
} from "./image-processing.config.js";

/**
 * Pure size calculations. No pixels are touched here.
 *
 * These predict what the processing will produce. The pipeline records the
 * dimensions Sharp actually reports, which may differ from a prediction by a
 * pixel at most.
 */

export interface Dimensions {
  width: number;
  height: number;
}

function assertDimensions(value: Dimensions): void {
  if (
    !Number.isInteger(value.width) ||
    !Number.isInteger(value.height) ||
    value.width < 1 ||
    value.height < 1
  ) {
    throw new RangeError("Width and height must be positive whole numbers.");
  }
}

/**
 * Dimensions as displayed, after the EXIF orientation is applied. Orientations
 * 5 to 8 are rotated by a quarter turn, so width and height swap. A missing
 * orientation means 1 (as stored).
 */
export function orientedDimensions(
  width: number,
  height: number,
  exifOrientation?: number,
): Dimensions {
  assertDimensions({ width, height });
  const orientation = exifOrientation ?? 1;
  if (!Number.isInteger(orientation) || orientation < 1 || orientation > 8) {
    throw new RangeError("The EXIF orientation must be a whole number from 1 to 8.");
  }
  return orientation >= 5 ? { width: height, height: width } : { width, height };
}

/**
 * Scales an image so its longer edge is `longEdge`, keeping the aspect ratio.
 * An image already no longer than that is returned unchanged: images are never
 * enlarged.
 */
export function fitWithin(source: Dimensions, longEdge: number): Dimensions {
  assertDimensions(source);
  if (!Number.isInteger(longEdge) || longEdge < 1) {
    throw new RangeError("The long edge must be a positive whole number.");
  }
  const sourceLong = Math.max(source.width, source.height);
  if (sourceLong <= longEdge) return { width: source.width, height: source.height };

  const scale = longEdge / sourceLong;
  return {
    width: Math.max(1, Math.round(source.width * scale)),
    height: Math.max(1, Math.round(source.height * scale)),
  };
}

export interface PlannedDerivative {
  variant: PhotoDerivativeVariant;
  format: PhotoDerivativeFormat;
  longEdge: number;
  width: number;
  height: number;
  watermarked: boolean;
  /** True when the source is smaller than the target, so it was kept at its own size. */
  upscaleAvoided: boolean;
}

/** What each configured derivative will look like for an image of the given (already oriented) size. */
export function planDerivatives(
  source: Dimensions,
  specs: readonly DerivativeSpec[],
): PlannedDerivative[] {
  assertDimensions(source);
  const sourceLong = Math.max(source.width, source.height);
  return specs.map((spec) => ({
    variant: spec.variant,
    format: spec.format,
    longEdge: spec.longEdge,
    ...fitWithin(source, spec.longEdge),
    watermarked: isWatermarkedVariant(spec.variant),
    upscaleAvoided: sourceLong < spec.longEdge,
  }));
}

/** Text height and margin, in pixels, for a watermark on an image of the given output size. */
export function watermarkMetrics(
  output: Dimensions,
  config: Pick<WatermarkConfig, "sizeRatio" | "minTextHeightPx" | "marginRatio">,
): { textHeightPx: number; marginPx: number } {
  assertDimensions(output);
  const longEdge = Math.max(output.width, output.height);
  return {
    textHeightPx: Math.max(config.minTextHeightPx, Math.round(longEdge * config.sizeRatio)),
    marginPx: Math.round(longEdge * config.marginRatio),
  };
}