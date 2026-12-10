import type { ImageInputErrorCode } from "./image-input.limits.js";

export type ImageProcessingErrorCode =
  | ImageInputErrorCode
  | "DECODE_FAILED"
  | "DERIVATIVE_FAILED"
  | "UNWATERMARKED_DERIVATIVE";

/**
 * A failure while checking or processing an image. Messages never contain file paths.
 *
 *  - DECODE_FAILED: the original itself cannot be read or fully decoded. Permanent.
 *    processImage decodes the original once, before any derivative is made.
 *  - DERIVATIVE_FAILED: the original decodes, but rendering the watermark or
 *    encoding a derivative failed (for example an encoder error under memory
 *    pressure). Retryable.
 */
export class ImageProcessingError extends Error {
  readonly code: ImageProcessingErrorCode;

  constructor(code: ImageProcessingErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "ImageProcessingError";
    this.code = code;
  }
}