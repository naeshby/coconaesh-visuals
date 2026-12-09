import {
  PHOTO_DERIVATIVE_FORMATS,
  PHOTO_DERIVATIVE_VARIANTS,
  type PhotoDerivativeVariant,
} from "@coconaesh/types";
import { z } from "zod";

/**
 * Configuration for the image processing service.
 *
 * Everything that may reasonably change lives here as data, so the processing
 * code never needs editing to change a size, a quality, a limit or the
 * watermark. Use resolveImageProcessingConfig() to apply overrides to the
 * defaults and validate the result.
 */

/** Variants whose name starts with WATERMARKED_ carry the watermark. */
export function isWatermarkedVariant(variant: PhotoDerivativeVariant): boolean {
  return variant.startsWith("WATERMARKED_");
}

const hexColour = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "must be a hex colour such as #f9dbbd");
const fraction = z.number().min(0).max(1);

// ---------------------------------------------------------------------------
// Derivatives
// ---------------------------------------------------------------------------

export const derivativeSpecSchema = z.strictObject({
  variant: z.enum(PHOTO_DERIVATIVE_VARIANTS),
  format: z.enum(PHOTO_DERIVATIVE_FORMATS),
  /** Length of the longer edge, in pixels. Images are never enlarged to reach it. */
  longEdge: z.number().int().min(64).max(10_000),
});
export type DerivativeSpec = z.infer<typeof derivativeSpecSchema>;

/**
 * The derivatives generated for public use. Every one must be a WATERMARKED_*
 * variant, so the configuration itself cannot describe an unwatermarked
 * public image.
 */
export const publicDerivativesSchema = z
  .array(derivativeSpecSchema)
  .min(1, "at least one derivative is required")
  .superRefine((specs, ctx) => {
    const seen = new Set<string>();
    specs.forEach((spec, index) => {
      const key = `${spec.variant}/${spec.format}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          message: `duplicate derivative ${key}`,
          path: [index],
        });
      }
      seen.add(key);
    });
  })
  .refine((specs) => specs.every((spec) => isWatermarkedVariant(spec.variant)), {
    message:
      "every public derivative must be a WATERMARKED_* variant, so no unwatermarked image can be public",
  });

// ---------------------------------------------------------------------------
// Encoding, limits, runtime
// ---------------------------------------------------------------------------

export const encodingSchema = z.strictObject({
  webp: z.strictObject({
    quality: z.number().int().min(1).max(100),
    effort: z.number().int().min(0).max(6),
  }),
  avif: z.strictObject({
    quality: z.number().int().min(1).max(100),
    effort: z.number().int().min(0).max(9),
  }),
  jpeg: z.strictObject({
    quality: z.number().int().min(1).max(100),
  }),
});

const inputFormatSchema = z.enum(["jpeg", "png", "webp", "tiff"]);
export type InputFormat = z.infer<typeof inputFormatSchema>;

export const limitsSchema = z.strictObject({
  maxInputBytes: z.number().int().min(1).max(2_147_483_647),
  /** Total pixels (width x height). The main defence against decompression bombs. */
  maxPixels: z.number().int().min(1).max(1_000_000_000),
  maxDimension: z.number().int().min(1).max(65_535),
  minDimension: z.number().int().min(1).max(1_000),
  allowedInputFormats: z.array(inputFormatSchema).min(1),
});

export const runtimeSchema = z.strictObject({
  /** Photographs processed at the same time. */
  photoConcurrency: z.number().int().min(1).max(8),
  /** Threads libvips (inside Sharp) may use for one image. */
  libvipsThreads: z.number().int().min(1).max(16),
  /** Sharp operation cache limits. */
  cacheMemoryMb: z.number().int().min(0).max(2048),
  cacheItems: z.number().int().min(0).max(1000),
  cacheFiles: z.number().int().min(0).max(100),
});

// ---------------------------------------------------------------------------
// Watermark
// ---------------------------------------------------------------------------

export const WATERMARK_POSITIONS = [
  "bottom-right",
  "bottom-left",
  "bottom-center",
  "top-right",
  "top-left",
] as const;

export const watermarkConfigSchema = z.strictObject({
  /** "text" today. A logo watermark can be added as another kind later. */
  kind: z.literal("text"),
  text: z.string().trim().min(1).max(80),
  /** The family name stored inside the font file, for example "Fraunces 72pt SemiBold". */
  fontFamily: z.string().trim().min(1).max(80),
  fontStyle: z.enum(["normal", "italic"]),
  /** Path to the font file, relative to apps/api. */
  fontFile: z.string().trim().min(1).max(200),
  colour: hexColour,
  opacity: fraction,
  shadow: z.strictObject({
    colour: hexColour,
    opacity: fraction,
    /** Shadow offset as a fraction of the text height. */
    offsetRatio: z.number().min(0).max(0.5),
  }),
  /** Text height as a fraction of the image's long edge. */
  sizeRatio: z.number().min(0.005).max(0.2),
  /** Smallest text height, in pixels, so tiny images stay legible. */
  minTextHeightPx: z.number().int().min(6).max(200),
  /** Distance from the edge as a fraction of the image's long edge. */
  marginRatio: z.number().min(0).max(0.2),
  position: z.enum(WATERMARK_POSITIONS),
  letterSpacingEm: z.number().min(-0.1).max(1),
});
export type WatermarkConfig = z.infer<typeof watermarkConfigSchema>;

// ---------------------------------------------------------------------------
// The whole configuration
// ---------------------------------------------------------------------------

export const imageProcessingConfigSchema = z.strictObject({
  publicDerivatives: publicDerivativesSchema,
  encoding: encodingSchema,
  limits: limitsSchema,
  runtime: runtimeSchema,
  watermark: watermarkConfigSchema,
});
export type ImageProcessingConfig = z.infer<typeof imageProcessingConfigSchema>;

/** The owner-approved starting values. */
export const defaultImageProcessingConfig: ImageProcessingConfig = {
  publicDerivatives: [
    { variant: "WATERMARKED_THUMBNAIL", format: "AVIF", longEdge: 480 },
    { variant: "WATERMARKED_THUMBNAIL", format: "WEBP", longEdge: 480 },
    { variant: "WATERMARKED_DISPLAY", format: "AVIF", longEdge: 1600 },
    { variant: "WATERMARKED_DISPLAY", format: "WEBP", longEdge: 1600 },
    { variant: "WATERMARKED_LARGE", format: "WEBP", longEdge: 2560 },
  ],
  encoding: {
    webp: { quality: 78, effort: 4 },
    // AVIF effort 3 was chosen by the owner after a measured comparison with
    // efforts 2 and 4 (three runs each, quality 55, two threads, 15 photographs).
    avif: { quality: 55, effort: 3 },
    jpeg: { quality: 82 },
  },
  limits: {
    maxInputBytes: 80 * 1024 * 1024,
    maxPixels: 120_000_000,
    maxDimension: 65_535,
    minDimension: 16,
    allowedInputFormats: ["jpeg"],
  },
  runtime: {
    photoConcurrency: 1,
    libvipsThreads: 2,
    cacheMemoryMb: 128,
    cacheItems: 50,
    cacheFiles: 0,
  },
  watermark: {
    kind: "text",
    text: "CocoNaesh Visuals",
    fontFamily: "Fraunces 72pt SemiBold",
    fontStyle: "italic",
    fontFile: "assets/fonts/Fraunces_72pt-SemiBoldItalic.ttf",
    colour: "#f9dbbd",
    opacity: 0.85,
    shadow: { colour: "#450920", opacity: 0.4, offsetRatio: 0.06 },
    sizeRatio: 0.03,
    minTextHeightPx: 10,
    marginRatio: 0.03,
    position: "bottom-right",
    letterSpacingEm: 0,
  },
};

type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends readonly unknown[]
    ? T[K]
    : T[K] extends object
      ? DeepPartial<T[K]>
      : T[K];
};
export type ImageProcessingConfigOverrides = DeepPartial<ImageProcessingConfig>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Objects are merged key by key. Arrays and other values replace the default wholesale. */
function merge(base: unknown, override: unknown): unknown {
  if (override === undefined) return base;
  if (isPlainObject(base) && isPlainObject(override)) {
    const result: Record<string, unknown> = { ...base };
    for (const [key, value] of Object.entries(override)) {
      if (key === "__proto__" || key === "constructor" || key === "prototype") {
        throw new TypeError(`Invalid configuration key: ${key}`);
      }
      result[key] = merge(base[key], value);
    }
    return result;
  }
  return override;
}

/** Applies overrides to the defaults, then validates the whole configuration. Throws if anything is invalid. */
export function resolveImageProcessingConfig(
  overrides: ImageProcessingConfigOverrides = {},
): ImageProcessingConfig {
  return imageProcessingConfigSchema.parse(
    merge(defaultImageProcessingConfig, overrides),
  );
}