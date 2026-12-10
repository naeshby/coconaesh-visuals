import { StorageError, StorageNotFoundError } from "../../lib/storage/storage.errors.js";
import { ImageProcessingError } from "../image-processing/image-processing.errors.js";

/**
 * Failure classification: which failures are permanent (retrying cannot
 * help) and which are retryable. This is the single table; the claim rules
 * and, later, the repository read the permanent codes from here.
 *
 * Unknown errors are retryable, and their messages are never stored: an
 * unexpected error's text could contain a file path.
 */

export type FailureKind = "permanent" | "retryable";

const KIND_BY_CODE = {
  EMPTY_INPUT: "permanent",
  INPUT_TOO_LARGE: "permanent",
  UNSUPPORTED_FORMAT: "permanent",
  INVALID_DIMENSIONS: "permanent",
  DIMENSIONS_TOO_SMALL: "permanent",
  DIMENSIONS_TOO_LARGE: "permanent",
  TOO_MANY_PIXELS: "permanent",
  DECODE_FAILED: "permanent",
  UNWATERMARKED_DERIVATIVE: "permanent",
  INVALID_CONFIGURATION: "permanent",
  ORIGINAL_MISSING: "permanent",
  DERIVATIVE_FAILED: "retryable",
  STORAGE_ERROR: "retryable",
  UNEXPECTED_ERROR: "retryable",
  PROCESSING_ABANDONED: "retryable",
} as const satisfies Record<string, FailureKind>;

export type ProcessingFailureCode = keyof typeof KIND_BY_CODE;

const ALL_CODES = Object.keys(KIND_BY_CODE) as ProcessingFailureCode[];

export const PERMANENT_FAILURE_CODES: readonly ProcessingFailureCode[] = ALL_CODES.filter(
  (code) => KIND_BY_CODE[code] === "permanent",
);
export const RETRYABLE_FAILURE_CODES: readonly ProcessingFailureCode[] = ALL_CODES.filter(
  (code) => KIND_BY_CODE[code] === "retryable",
);

export function failureKindOf(code: ProcessingFailureCode): FailureKind {
  return KIND_BY_CODE[code];
}

/** True for a stored error code that marks a permanent failure. A missing or unknown code is not permanent. */
export function isPermanentFailureCode(code: string | null): boolean {
  return code !== null && (PERMANENT_FAILURE_CODES as readonly string[]).includes(code);
}

export interface ProcessingFailure {
  code: ProcessingFailureCode;
  kind: FailureKind;
  /** Safe to store and show: never contains a path, a stack or file content. */
  message: string;
}

export const MAX_FAILURE_MESSAGE_LENGTH = 500;

/** A fault in the processing set-up, found while a photograph is being processed. */
export class ProcessingConfigurationError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "ProcessingConfigurationError";
  }
}

function failure(code: ProcessingFailureCode, message: string): ProcessingFailure {
  return {
    code,
    kind: KIND_BY_CODE[code],
    message: message.slice(0, MAX_FAILURE_MESSAGE_LENGTH),
  };
}

/** Turns anything thrown while processing into a stored code, a kind and a safe message. */
export function classifyProcessingFailure(error: unknown): ProcessingFailure {
  if (error instanceof ImageProcessingError) return failure(error.code, error.message);

  if (error instanceof ProcessingConfigurationError) {
    return failure("INVALID_CONFIGURATION", "The processing configuration is invalid.");
  }

  if (error instanceof StorageNotFoundError) {
    return failure("ORIGINAL_MISSING", "The original file was not found in storage.");
  }
  if (error instanceof StorageError) {
    return failure("STORAGE_ERROR", "Storage failed while processing the photograph.");
  }

  return failure("UNEXPECTED_ERROR", "An unexpected error occurred while processing the photograph.");
}
