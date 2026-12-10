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
import { PIPELINE_BEHAVIOUR, type PipelineBehaviour } from "./pipeline-version.js";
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
 *
 * Fixed behaviours come from PIPELINE_BEHAVIOUR, the same constant that is
 * hashed into every processing profile. The pipeline applies the colour space
 * and the resize fit, and refuses any value it cannot honour, so the profile
 * can never describe something the code does not do.
 *
 * Failure classes:
 *  - DECODE_FAILED: the original cannot be read or fully decoded. Permanent.
 *    The original is fully decoded once, in processImage, before any derivative
 *    work starts.
 *  - DERIVATIVE_FAILED: the original decodes, but rendering the watermark or
 *    encoding a derivative failed. Retryable.
 *  - Input-limit and configuration errors keep their own codes.
 */

// Types taken from the value itself, so they match whatever Sharp's typings provide.
type SharpInstance = ReturnType<typeof sharp>;
type SharpMetadata = Awaited<ReturnType<SharpInstance["metadata"]>>;

/**
 * Long edge of the throw-away decode used to prove the original is intact.
 * Sharp decodes JPEG at a reduced size but still reads the whole compressed
 * stream, so truncated and cut-off files are rejected. Measured on 15 real
 * photographs: about four times faster than Sharp's stats().
 */
const SOURCE_CHECK_EDGE = 64;

const RESIZE_FITS = ["cover", "contain", "fill", "inside", "outside"] as const;
type ResizeFit = (typeof RESIZE_FITS)[number];

const resizeFitOf = (value: string): ResizeFit | undefined =>
  RESIZE_FITS.find((fit) => fit === value);

/** The behaviour values the pipeline applies, once they are known to be supported. */
interface ResolvedBehaviour {
  colourSpace: string;
  fit: ResizeFit;
}

/**
 * Applies what it can and refuses what it cannot. A behaviour the pipeline does
 * not implement must not sit in the profile as if it were in force.
 */
function resolveBehaviour(behaviour: PipelineBehaviour): ResolvedBehaviour {
  const problems: string[] = [];
  // Sharp does not validate colour space names, so a typo would be ignored
  // silently. Every derivative is sRGB, so that is the only accepted value.
  if (behaviour.colourSpace !== "srgb") problems.push('colourSpace must be "srgb"');
  // The sizing plan assumes oriented output, so the pipeline always auto-orients.
  if (!behaviour.autoOrient) problems.push("autoOrient must be true");
  // Sharp drops all metadata unless asked to keep it, and the pipeline never asks.
  if (behaviour.metadata !== "none") problems.push('metadata must be "none"');
  // The sizing plan never enlarges.
  if (behaviour.enlargement) problems.push("enlargement must be false");
  const fit = resizeFitOf(behaviour.resizeFit);
  if (fit === undefined) problems.push("resizeFit is not a known fit");

  if (problems.length > 0 || fit === undefined) {
    throw new Error(`Unsupported pipeline behaviour: ${problems.join("; ")}.`);
  }
  return { colourSpace: behaviour.colourSpace, fit };
}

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
  /** Defaults to PIPELINE_BEHAVIOUR. Overridable so tests can prove the pipeline reads it. */
  behaviour?: PipelineBehaviour;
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

/**
 * Proves the original decodes completely. Called after the cheap checks
 * (size, dimensions, configuration) and before any derivative is made, so a
 * damaged original is reported as DECODE_FAILED and never as a derivative failure.
 */
async function verifySourceDecodes(source: Buffer, config: ImageProcessingConfig): Promise<void> {
  try {
    await sharp(source, { limitInputPixels: config.limits.maxPixels, failOn: "truncated" })
      .resize({ width: SOURCE_CHECK_EDGE, height: SOURCE_CHECK_EDGE, fit: "inside" })
      .raw()
      .toBuffer();
  } catch (error) {
    throw new ImageProcessingError("DECODE_FAILED", "The image could not be decoded.", {
      cause: error,
    });
  }
}

async function renderOne(
  source: Buffer,
  item: PlannedDerivative,
  options: ProcessImageOptions,
  behaviour: ResolvedBehaviour,
): Promise<ProcessedDerivative> {
  const { config, watermark } = options;

  try {
    const overlay = await watermark.render({ width: item.width, height: item.height });

    // No withMetadata / keepExif / keepIccProfile anywhere: Sharp drops all metadata by default.
    const pipeline = encode(
      sharp(source, { limitInputPixels: config.limits.maxPixels, failOn: "truncated" })
        .autoOrient()
        .resize({ width: item.width, height: item.height, fit: behaviour.fit })
        .toColourspace(behaviour.colourSpace)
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
    // An error that already carries a classification keeps it.
    if (error instanceof ImageProcessingError) throw error;
    // The original was proven to decode, so anything else here is a failure to
    // make the derivative (watermark rendering or encoding). Retryable.
    throw new ImageProcessingError("DERIVATIVE_FAILED", "A derivative could not be produced.", {
      cause: error,
    });
  }
}

async function* generate(
  source: Buffer,
  plan: readonly PlannedDerivative[],
  options: ProcessImageOptions,
  behaviour: ResolvedBehaviour,
): AsyncGenerator<ProcessedDerivative, void, undefined> {
  for (const item of plan) {
    yield await renderOne(source, item, options, behaviour);
  }
}

/**
 * Validates the image, reads its facts, proves it decodes and prepares the
 * derivatives. No derivative is rendered until it is requested.
 */
export async function processImage(
  source: Buffer,
  options: ProcessImageOptions,
): Promise<ProcessedImage> {
  const { config } = options;
  const behaviour = resolveBehaviour(options.behaviour ?? PIPELINE_BEHAVIOUR);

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

  // The pixel limit has been checked above, so this decode is bounded.
  await verifySourceDecodes(source, config);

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
    derivatives: generate(source, plan, options, behaviour),
  };
}