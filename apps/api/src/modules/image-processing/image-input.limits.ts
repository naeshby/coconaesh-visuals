import type { ImageProcessingConfig } from "./image-processing.config.js";

/**
 * Checks on an image before it is decoded, as pure functions.
 *
 * The first check needs only the file size and its first bytes. The second
 * needs the width and height, which Sharp can read from the file header
 * without decoding the picture. Together they stop malformed files and
 * decompression bombs before any real work starts.
 */

export type ImageInputLimits = ImageProcessingConfig["limits"];

export type DetectedImageFormat =
  | "jpeg"
  | "png"
  | "webp"
  | "tiff"
  | "gif"
  | "heif"
  | "unknown";

export type ImageInputErrorCode =
  | "EMPTY_INPUT"
  | "INPUT_TOO_LARGE"
  | "UNSUPPORTED_FORMAT"
  | "INVALID_DIMENSIONS"
  | "DIMENSIONS_TOO_SMALL"
  | "DIMENSIONS_TOO_LARGE"
  | "TOO_MANY_PIXELS";

export type InputCheck =
  | { ok: true }
  | { ok: false; code: ImageInputErrorCode; message: string };

function fail(code: ImageInputErrorCode, message: string): InputCheck {
  return { ok: false, code, message };
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.subarray(start, end));
}

/** Identifies a file by its first bytes (its signature), never by its name. */
export function detectImageFormat(header: Uint8Array): DetectedImageFormat {
  const b = header;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (
    b.length >= 8 &&
    b[0] === 0x89 &&
    b[1] === 0x50 &&
    b[2] === 0x4e &&
    b[3] === 0x47 &&
    b[4] === 0x0d &&
    b[5] === 0x0a &&
    b[6] === 0x1a &&
    b[7] === 0x0a
  ) {
    return "png";
  }
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP") return "webp";
  if (
    b.length >= 4 &&
    ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2a && b[3] === 0x00) ||
      (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0x00 && b[3] === 0x2a))
  ) {
    return "tiff";
  }
  if (b.length >= 6 && (ascii(b, 0, 6) === "GIF87a" || ascii(b, 0, 6) === "GIF89a")) return "gif";
  if (b.length >= 12 && ascii(b, 4, 8) === "ftyp") return "heif";
  return "unknown";
}

/** Stage 1: size and signature, before anything is decoded. `header` is the first bytes of the file (a few dozen are enough). */
export function checkInputBytes(
  input: { sizeBytes: number; header: Uint8Array },
  limits: ImageInputLimits,
): InputCheck {
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return fail("EMPTY_INPUT", "The file is empty.");
  }
  if (input.sizeBytes > limits.maxInputBytes) {
    return fail(
      "INPUT_TOO_LARGE",
      `The file is larger than the ${limits.maxInputBytes} byte limit.`,
    );
  }
  const detected = detectImageFormat(input.header);
  const allowed: readonly string[] = limits.allowedInputFormats;
  if (detected === "unknown" || !allowed.includes(detected)) {
    return fail(
      "UNSUPPORTED_FORMAT",
      `This file is not an accepted image type (detected: ${detected}). Accepted: ${limits.allowedInputFormats.join(", ")}.`,
    );
  }
  return { ok: true };
}

/** Stage 2: dimensions read from the file header, before the picture is decoded. */
export function checkInputDimensions(
  dimensions: { width: number; height: number },
  limits: ImageInputLimits,
): InputCheck {
  const { width, height } = dimensions;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    return fail("INVALID_DIMENSIONS", "The image dimensions are not valid.");
  }
  if (width < limits.minDimension || height < limits.minDimension) {
    return fail(
      "DIMENSIONS_TOO_SMALL",
      `Both sides must be at least ${limits.minDimension} pixels.`,
    );
  }
  if (width > limits.maxDimension || height > limits.maxDimension) {
    return fail(
      "DIMENSIONS_TOO_LARGE",
      `Neither side may be longer than ${limits.maxDimension} pixels.`,
    );
  }
  if (width * height > limits.maxPixels) {
    return fail(
      "TOO_MANY_PIXELS",
      `The image has more than ${limits.maxPixels} pixels.`,
    );
  }
  return { ok: true };
}