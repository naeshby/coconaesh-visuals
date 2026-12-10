import { describe, expect, it } from "vitest";
import {
  StorageAlreadyExistsError,
  StorageInvalidKeyError,
  StorageIoError,
  StorageNotFoundError,
} from "../../lib/storage/storage.errors.js";
import {
  ImageProcessingError,
  type ImageProcessingErrorCode,
} from "../image-processing/image-processing.errors.js";
import {
  MAX_FAILURE_MESSAGE_LENGTH,
  ProcessingConfigurationError,
  classifyProcessingFailure,
  failureKindOf,
  isPermanentFailureCode,
  type FailureKind,
} from "./processing-failures.js";

const imageErrorKinds: Array<[ImageProcessingErrorCode, FailureKind]> = [
  ["EMPTY_INPUT", "permanent"], ["INPUT_TOO_LARGE", "permanent"],
  ["UNSUPPORTED_FORMAT", "permanent"], ["INVALID_DIMENSIONS", "permanent"],
  ["DIMENSIONS_TOO_SMALL", "permanent"], ["DIMENSIONS_TOO_LARGE", "permanent"],
  ["TOO_MANY_PIXELS", "permanent"], ["DECODE_FAILED", "permanent"],
  ["UNWATERMARKED_DERIVATIVE", "permanent"], ["DERIVATIVE_FAILED", "retryable"],
];

describe("classifyProcessingFailure", () => {
  it.each(imageErrorKinds)("classifies the image error %s as %s", (code, kind) => {
    expect(classifyProcessingFailure(new ImageProcessingError(code, "A safe message.")))
      .toEqual({ code, kind, message: "A safe message." });
  });

  it("classifies a missing original as permanent, without naming its location", () => {
    const result = classifyProcessingFailure(new StorageNotFoundError("originals", "abc/original.jpg"));
    expect(result.code).toBe("ORIGINAL_MISSING");
    expect(result.kind).toBe("permanent");
    expect(result.message).not.toContain("abc/original.jpg");
  });

  it.each([
    ["an I/O failure", new StorageIoError("write", new Error("disk full"))],
    ["an existing object", new StorageAlreadyExistsError("derivatives", "a/b.webp")],
    ["an invalid key", new StorageInvalidKeyError("bad")],
  ])("classifies %s as a retryable storage error", (_label, error) => {
    expect(classifyProcessingFailure(error)).toMatchObject({ code: "STORAGE_ERROR", kind: "retryable" });
  });

  it("classifies a configuration fault as permanent", () => {
    expect(classifyProcessingFailure(new ProcessingConfigurationError("bad setting")))
      .toMatchObject({ code: "INVALID_CONFIGURATION", kind: "permanent" });
  });

  it.each([["an Error", new Error("boom")], ["a string", "boom"], ["null", null], ["undefined", undefined]])(
    "defaults to a retryable unexpected error for %s",
    (_label, value) => {
      expect(classifyProcessingFailure(value)).toMatchObject({ code: "UNEXPECTED_ERROR", kind: "retryable" });
    },
  );

  it("never copies text from an unknown error", () => {
    const result = classifyProcessingFailure(new Error("failed at /home/naeshby/secret.jpg"));
    expect(result.message).not.toContain("naeshby");
  });

  it("limits the stored message length", () => {
    const result = classifyProcessingFailure(new ImageProcessingError("DECODE_FAILED", "x".repeat(2000)));
    expect(result.message.length).toBeLessThanOrEqual(MAX_FAILURE_MESSAGE_LENGTH);
  });
});

describe("isPermanentFailureCode", () => {
  it("handles missing, known and unknown codes", () => {
    expect(isPermanentFailureCode(null)).toBe(false);
    expect(isPermanentFailureCode("DECODE_FAILED")).toBe(true);
    expect(isPermanentFailureCode("STORAGE_ERROR")).toBe(false);
    expect(isPermanentFailureCode("SOMETHING_ELSE")).toBe(false);
  });
});

describe("failureKindOf", () => {
  it("treats abandoned work as retryable", () => {
    expect(failureKindOf("PROCESSING_ABANDONED")).toBe("retryable");
  });
});
