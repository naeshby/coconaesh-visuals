import type { StorageArea } from "./storage.types.js";

/**
 * Base class for every storage failure.
 *
 * Messages never contain filesystem paths or credentials, so they are safe to
 * log. The original low-level error, when there is one, is kept in `cause`.
 */
export class StorageError extends Error {
  readonly code: string;

  constructor(code: string, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = new.target.name;
    this.code = code;
  }
}

/** The key is malformed, or would resolve outside its storage area. */
export class StorageInvalidKeyError extends StorageError {
  constructor(reason: string) {
    super("STORAGE_INVALID_KEY", `Invalid storage key: ${reason}.`);
  }
}

export class StorageInvalidAreaError extends StorageError {
  constructor() {
    super("STORAGE_INVALID_AREA", "Unknown storage area.");
  }
}

export class StorageNotFoundError extends StorageError {
  constructor(area: StorageArea, key: string) {
    super("STORAGE_NOT_FOUND", `Storage object not found: ${area}/${key}.`);
  }
}

export class StorageAlreadyExistsError extends StorageError {
  constructor(area: StorageArea, key: string) {
    super(
      "STORAGE_ALREADY_EXISTS",
      `Storage object already exists: ${area}/${key}.`,
    );
  }
}

/** An unexpected failure from the underlying store (disk error, permissions, and so on). */
export class StorageIoError extends StorageError {
  constructor(operation: string, cause: unknown) {
    super("STORAGE_IO_ERROR", `Storage operation failed: ${operation}.`, {
      cause,
    });
  }
}