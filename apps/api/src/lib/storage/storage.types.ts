import type { Readable } from "node:stream";

/**
 * The three logically separate regions of storage.
 *
 * - originals:   the photographer's untouched files. Private. Never served
 *                directly; only the API may read them, after authorisation.
 * - derivatives: generated sizes and formats (plain and watermarked). Which
 *                of these may be public is decided by the service layer from
 *                the database, not by storage.
 * - temporary:   uploads and work in progress. Safe to clear.
 */
export const STORAGE_AREAS = ["originals", "derivatives", "temporary"] as const;
export type StorageArea = (typeof STORAGE_AREAS)[number];

/** Data accepted by `put`. Streams are preferred for large photographs. */
export type StorageSource = Buffer | Uint8Array | Readable;

export interface StorageLocation {
  area: StorageArea;
  /** Relative, validated key such as "3f2b…/original.jpg". Never a path. */
  key: string;
}

export interface StorageObjectInfo extends StorageLocation {
  sizeBytes: number;
  modifiedAt: Date;
}

export interface WriteOptions {
  /** Replace an existing object. Defaults to false: existing objects are never overwritten silently. */
  overwrite?: boolean;
}

/**
 * Everything the gallery logic may ask of storage.
 *
 * The interface deliberately has no "public URL" method. Nothing outside the
 * API can address an object; files reach browsers only through API routes
 * (and, later, signed URLs). An S3-compatible adapter can implement exactly
 * this interface without any change to gallery business logic.
 */
export interface StorageAdapter {
  /** Create the areas if needed and confirm they can be read and written. Safe to call repeatedly. */
  ensureReady(): Promise<void>;

  /** Store an object atomically. Rejects with StorageAlreadyExistsError unless `overwrite` is set. */
  put(
    area: StorageArea,
    key: string,
    source: StorageSource,
    options?: WriteOptions,
  ): Promise<StorageObjectInfo>;

  /** Open an object for reading. Rejects with StorageNotFoundError if it does not exist. */
  getStream(area: StorageArea, key: string): Promise<Readable>;

  /** Object details, or null if it does not exist. */
  stat(area: StorageArea, key: string): Promise<StorageObjectInfo | null>;

  exists(area: StorageArea, key: string): Promise<boolean>;

  /** Remove an object. Resolves true if something was removed, false if nothing was there. */
  delete(area: StorageArea, key: string): Promise<boolean>;

  /** Move an object, possibly between areas (for example temporary to originals). */
  move(
    from: StorageLocation,
    to: StorageLocation,
    options?: WriteOptions,
  ): Promise<StorageObjectInfo>;

  /** Keys under an optional prefix (a directory-style key, no trailing slash), sorted. */
  list(area: StorageArea, prefix?: string): Promise<string[]>;
}