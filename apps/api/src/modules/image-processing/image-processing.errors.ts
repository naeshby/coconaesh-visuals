import type { ImageInputErrorCode } from "./image-input.limits.js";

export type ImageProcessingErrorCode =
  | ImageInputErrorCode
  | "DECODE_FAILED"
  | "UNWATERMARKED_DERIVATIVE";

/** A failure while checking or processing an image. Messages never contain file paths. */
export class ImageProcessingError extends Error {
  readonly code: ImageProcessingErrorCode;

  constructor(code: ImageProcessingErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "ImageProcessingError";
    this.code = code;
  }
}