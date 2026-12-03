import { StorageInvalidKeyError } from "./storage.errors.js";

/**
 * Storage keys are relative, slash-separated names such as
 * "3f2b8c1e-5d4a-4e7b-9a6c-1d2e3f4a5b6c/display.webp".
 *
 * The rules are strict on purpose, so a key can never be turned into a path
 * that leaves its storage area:
 *  - ASCII letters, digits, "_", "-" and "." only (no spaces, no "%", no "\" or ":")
 *  - each segment starts with a letter, digit or "_" (so no ".", "..", or hidden names;
 *    the adapter's own temporary files start with "." and can never collide with a key)
 *  - no empty segments, which rules out a leading "/", "//" and a trailing "/"
 */
export const MAX_KEY_LENGTH = 512;
export const MAX_SEGMENT_LENGTH = 200;

const SEGMENT_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9._-]*$/;

export function isValidStorageSegment(segment: string): boolean {
  return segment.length <= MAX_SEGMENT_LENGTH && SEGMENT_PATTERN.test(segment);
}

export function assertValidStorageKey(key: unknown): asserts key is string {
  if (typeof key !== "string") {
    throw new StorageInvalidKeyError("must be a string");
  }
  if (key.length === 0) {
    throw new StorageInvalidKeyError("must not be empty");
  }
  if (key.length > MAX_KEY_LENGTH) {
    throw new StorageInvalidKeyError(
      `must be at most ${MAX_KEY_LENGTH} characters`,
    );
  }

  for (const segment of key.split("/")) {
    if (segment === "") {
      throw new StorageInvalidKeyError(
        "must not start or end with a slash or contain an empty segment",
      );
    }
    if (segment === "." || segment === "..") {
      throw new StorageInvalidKeyError("must not contain relative segments");
    }
    if (!isValidStorageSegment(segment)) {
      throw new StorageInvalidKeyError(
        "contains unsupported characters or an over-long segment",
      );
    }
  }
}

/** A prefix is either empty (the whole area) or a valid key naming a directory. */
export function assertValidStoragePrefix(
  prefix: unknown,
): asserts prefix is string {
  if (prefix === "") return;
  assertValidStorageKey(prefix);
}