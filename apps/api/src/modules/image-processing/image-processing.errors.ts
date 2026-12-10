import type { ImageInputErrorCode } from "./image-input.limits.js";

export type ImageProcessingErrorCode =
  | ImageInputErrorCode
  | "DECODE_FAILED"
  | "DERIVATIVE_FAILED"
  | "UNWATERMARKED_DERIVATIVE";

/**
 * A failure while checking or processing an image. Messages never contain file paths.
 *
 *  - DECODE_FAILED: the original itself cannot be read or decoded. Permanent.
 *  - DERIVATIVE_FAILED: the original decodes, but producing a derivative failed
 *    (for example an encoder error under memory pressure). Retryable. The
 *    pipeline starts using this code in Phase 2A.5, batch 3; until then it
 *    reports every rendering failure as DECODE_FAILED.
 */
export class ImageProcessingError extends Error {
  readonly code: ImageProcessingErrorCode;

  constructor(code: ImageProcessingErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "ImageProcessingError";
    this.code = code;
  }
}