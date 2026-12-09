import type { PhotoDerivativeFormat, PhotoDerivativeVariant } from "@coconaesh/types";
import sharp from "sharp";
import { checkInputBytes, checkInputDimensions, type InputCheck } from "./image-input.limits.js";
import { ImageProcessingError } from "./image-processing.errors.js";
import type { ImageProcessingConfig } from "./image-processing.config.js";
import {
  orientedDimensions,
  planDerivatives,
  type PlannedDerivative,
} from "./image-sizing.js";
import type { WatermarkRenderer } from "./watermark-renderer.js";

/**
 * The core image pipeline.
 *
 * It is independent of the database, the importer, the API and storage: it
 * takes the original image bytes and hands back derivative bytes. The caller
 * writes them to storage.
 *
 * The original is only ever read. Every derivative is oriented, resized to its
 * planned size (never enlarged), converted to sRGB, watermarked and encoded
 * with NO metadata: no EXIF (so no GPS), no XMP, no IPTC and no ICC profile.
 */

// Types taken from the value itself, so they match whatever Sharp's typings provide.
type SharpInstance = ReturnType<typeof sharp>;
type SharpMetadata = Awaited<ReturnType<SharpInstance["metadata"]>>;

export interface ImageFacts {
  /** The format Sharp detected, for example "jpeg". */
  format: string;
  /** Size as stored in the file. */
  storedWidth: number;
  storedHeight: number;
  /** EXIF orientation, 1 to 8 (1 when the file has none). */
  orientation: number;
  /** Size as displayed, after the orientation is applied. This is what to record. */
  width: number;
  height: number;
  sizeBytes: number;
  hadIccProfile: boolean;
}

export interface ProcessedDerivative {
  variant: PhotoDerivativeVariant;
  format: PhotoDerivativeFormat;
  /** The real output size, as reported by Sharp. */
  width: number;
  height: number;
  sizeBytes: number;
  data: Buffer;
  watermarkProfile: string;
}

export interface ProcessedImage {
  facts: ImageFacts;
  /**
   * Derivatives, one per request. Each is made only when asked for, so the
   * caller can write one to storage and let it go before the next is created.
   */
  derivatives: AsyncGenerator<ProcessedDerivative, void, undefined>;
}

export interface ProcessImageOptions {
  config: ImageProcessingConfig;
  watermark: WatermarkRenderer;
}

function assertAllowed(check: InputCheck): void {
  if (!check.ok) throw new ImageProcessingError(check.code, check.message);
}

function encode(
  image: SharpInstance,
  format: PhotoDerivativeFormat,
  encoding: ImageProcessingConfig["encoding"],
): SharpInstance {
  switch (format) {
    case "AVIF":
      return image.avif({ quality: encoding.avif.quality, effort: encoding.avif.effort });
    case "WEBP":
      return image.webp({ quality: encoding.webp.quality, effort: encoding.webp.effort });
    case "JPEG":
      return image.jpeg({ quality: encoding.jpeg.quality, progressive: true, mozjpeg: true });
  }
}

async function renderOne(
  source: Buffer,
  item: PlannedDerivative,
  options: ProcessImageOptions,
): Promise<ProcessedDerivative> {
  const { config, watermark } = options;
  const overlay = await watermark.render({ width: item.width, height: item.height });

  try {
    // No withMetadata / keepExif / keepIccProfile anywhere: Sharp drops all metadata by default.
    const pipeline = encode(
      sharp(source, { limitInputPixels: config.limits.maxPixels, failOn: "truncated" })
        .autoOrient()
        .resize({ width: item.width, height: item.height, fit: "fill" })
        .toColourspace("srgb")
        .composite([{ input: overlay.input, left: overlay.left, top: overlay.top }]),
      item.format,
      config.encoding,
    );
    const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });
    return {
      variant: item.variant,
      format: item.format,
      width: info.width,
      height: info.height,
      sizeBytes: info.size,
      data,
      watermarkProfile: watermark.profile,
    };
  } catch (error) {
    throw new ImageProcessingError("DECODE_FAILED", "The image could not be processed.", {
      cause: error,
    });
  }
}

async function* generate(
  source: Buffer,
  plan: readonly PlannedDerivative[],
  options: ProcessImageOptions,
): AsyncGenerator<ProcessedDerivative, void, undefined> {
  for (const item of plan) {
    yield await renderOne(source, item, options);
  }
}

/**
 * Validates the image, reads its facts and prepares the derivatives. Nothing
 * is rendered until the derivatives are requested.
 */
export async function processImage(
  source: Buffer,
  options: ProcessImageOptions,
): Promise<ProcessedImage> {
  const { config } = options;

  assertAllowed(
    checkInputBytes({ sizeBytes: source.length, header: source.subarray(0, 32) }, config.limits),
  );

  let metadata: SharpMetadata;
  try {
    // Header only. The pixel limit is checked by us below, so the error is a clear one.
    metadata = await sharp(source, { limitInputPixels: false, failOn: "truncated" }).metadata();
  } catch (error) {
    throw new ImageProcessingError("DECODE_FAILED", "The image could not be read.", {
      cause: error,
    });
  }
  if (metadata.width === undefined || metadata.height === undefined || !metadata.format) {
    throw new ImageProcessingError("DECODE_FAILED", "The image could not be read.");
  }

  assertAllowed(checkInputDimensions({ width: metadata.width, height: metadata.height }, config.limits));

  const orientation =
    metadata.orientation !== undefined && metadata.orientation >= 1 && metadata.orientation <= 8
      ? metadata.orientation
      : 1;
  const displayed = orientedDimensions(metadata.width, metadata.height, orientation);

  const plan = planDerivatives(displayed, config.publicDerivatives);
  if (plan.some((item) => !item.watermarked)) {
    throw new ImageProcessingError(
      "UNWATERMARKED_DERIVATIVE",
      "Every public derivative must be watermarked.",
    );
  }

  return {
    facts: {
      format: metadata.format,
      storedWidth: metadata.width,
      storedHeight: metadata.height,
      orientation,
      width: displayed.width,
      height: displayed.height,
      sizeBytes: source.length,
      hadIccProfile: metadata.icc !== undefined,
    },
    derivatives: generate(source, plan, options),
  };
}