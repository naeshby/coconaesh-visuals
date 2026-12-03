import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as fsp from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import {
  assertValidStorageKey,
  assertValidStoragePrefix,
  isValidStorageSegment,
} from "./storage-key.js";
import {
  StorageAlreadyExistsError,
  StorageError,
  StorageInvalidAreaError,
  StorageInvalidKeyError,
  StorageIoError,
  StorageNotFoundError,
} from "./storage.errors.js";
import {
  STORAGE_AREAS,
  type StorageAdapter,
  type StorageArea,
  type StorageLocation,
  type StorageObjectInfo,
  type StorageSource,
  type WriteOptions,
} from "./storage.types.js";

/** The filesystem operations the adapter uses. Tests replace individual ones to simulate failures. */
export interface LocalStorageFs {
  access: typeof fsp.access;
  link: typeof fsp.link;
  lstat: typeof fsp.lstat;
  mkdir: typeof fsp.mkdir;
  readdir: typeof fsp.readdir;
  realpath: typeof fsp.realpath;
  rename: typeof fsp.rename;
  unlink: typeof fsp.unlink;
  createReadStream: typeof fs.createReadStream;
  createWriteStream: typeof fs.createWriteStream;
}

export const nodeFs: LocalStorageFs = {
  access: fsp.access,
  link: fsp.link,
  lstat: fsp.lstat,
  mkdir: fsp.mkdir,
  readdir: fsp.readdir,
  realpath: fsp.realpath,
  rename: fsp.rename,
  unlink: fsp.unlink,
  createReadStream: fs.createReadStream,
  createWriteStream: fs.createWriteStream,
};

export interface LocalStorageOptions {
  /** Absolute path of the storage root. It holds one folder per storage area. */
  rootDir: string;
  /** Override filesystem operations (used by tests). */
  fs?: LocalStorageFs;
}

// Owner-only permissions: photographs are private by default.
const DIR_MODE = 0o700;
const FILE_MODE = 0o600;
// Temporary files start with "." so they can never collide with a valid key.
const TEMP_PREFIX = ".tmp-";

function hasCode(error: unknown, ...codes: string[]): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    codes.includes(error.code)
  );
}

function isInside(parent: string, child: string): boolean {
  const relative = path.relative(parent, child);
  if (relative === "") return true;
  if (path.isAbsolute(relative)) return false;
  return relative !== ".." && !relative.startsWith(`..${path.sep}`);
}

function assertArea(area: unknown): asserts area is StorageArea {
  if (!STORAGE_AREAS.includes(area as StorageArea)) {
    throw new StorageInvalidAreaError();
  }
}

function toReadable(source: StorageSource): Readable {
  if (source instanceof Readable) return source;
  return Readable.from([Buffer.isBuffer(source) ? source : Buffer.from(source)]);
}

/** Turns unexpected failures into StorageIoError; storage errors pass through unchanged. */
async function guard<T>(operation: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageIoError(operation, error);
  }
}

/**
 * Stores objects as files under `rootDir/<area>/<key>`.
 *
 * Safety rules:
 *  - keys are validated first (see storage-key.ts), then the final path is
 *    checked again to be inside its area, after resolving symbolic links;
 *  - symbolic links inside an area are refused, so nothing in an area can
 *    point somewhere else (an area folder itself may be a symlink, for
 *    example to another drive);
 *  - writes go to a temporary file in the target folder and are then moved
 *    into place, so a reader never sees a half-written photograph;
 *  - an existing object is never replaced unless the caller says so.
 */
export function createLocalStorageAdapter(
  options: LocalStorageOptions,
): StorageAdapter {
  if (!path.isAbsolute(options.rootDir)) {
    throw new Error("Local storage rootDir must be an absolute path.");
  }
  const root = path.resolve(options.rootDir);
  const io = options.fs ?? nodeFs;

  function areaDir(area: StorageArea): string {
    return path.join(root, area);
  }

  function targetPath(area: StorageArea, key: string): string {
    assertArea(area);
    assertValidStorageKey(key);
    const dir = areaDir(area);
    const target = path.join(dir, ...key.split("/"));
    // Belt and braces: validation already makes this impossible.
    if (!isInside(dir, target)) {
      throw new StorageInvalidKeyError("resolves outside the storage area");
    }
    return target;
  }

  async function infoFor(
    area: StorageArea,
    key: string,
    file: string,
  ): Promise<StorageObjectInfo> {
    const stats = await io.lstat(file);
    return { area, key, sizeBytes: stats.size, modifiedAt: stats.mtime };
  }

  /** Locates an existing regular file safely. Returns null if it is missing or is not a file. */
  async function locate(
    area: StorageArea,
    key: string,
  ): Promise<{ real: string } | null> {
    const target = targetPath(area, key);

    let areaReal: string;
    try {
      areaReal = await io.realpath(areaDir(area));
    } catch (error) {
      if (hasCode(error, "ENOENT", "ENOTDIR")) return null;
      throw error;
    }

    let stats;
    try {
      stats = await io.lstat(target);
    } catch (error) {
      if (hasCode(error, "ENOENT", "ENOTDIR")) return null;
      throw error;
    }

    if (stats.isSymbolicLink()) {
      throw new StorageInvalidKeyError("symbolic links are not allowed");
    }
    const real = await io.realpath(target);
    if (!isInside(areaReal, real)) {
      throw new StorageInvalidKeyError("resolves outside the storage area");
    }
    if (!stats.isFile()) return null;
    return { real };
  }

  /**
   * Makes sure the folder for a new object exists and really lies inside the
   * area, even if part of the path is a symbolic link. Returns the final
   * file path, built from the verified real folder.
   */
  async function prepareDestination(
    area: StorageArea,
    key: string,
  ): Promise<string> {
    const target = targetPath(area, key);
    const dir = areaDir(area);
    await io.mkdir(dir, { recursive: true, mode: DIR_MODE });
    const areaReal = await io.realpath(dir);
    const parent = path.dirname(target);

    // Check the deepest folder that already exists BEFORE creating anything,
    // so mkdir can never follow a symlink out of the area.
    let probe = parent;
    for (;;) {
      try {
        const real = await io.realpath(probe);
        if (!isInside(areaReal, real)) {
          throw new StorageInvalidKeyError("resolves outside the storage area");
        }
        break;
      } catch (error) {
        if (error instanceof StorageError) throw error;
        if (hasCode(error, "ENOENT") && probe !== dir) {
          probe = path.dirname(probe);
          continue;
        }
        throw error;
      }
    }

    await io.mkdir(parent, { recursive: true, mode: DIR_MODE });
    const parentReal = await io.realpath(parent);
    if (!isInside(areaReal, parentReal)) {
      throw new StorageInvalidKeyError("resolves outside the storage area");
    }
    return path.join(parentReal, path.basename(target));
  }

  async function putObject(
    area: StorageArea,
    key: string,
    source: StorageSource,
    writeOptions?: WriteOptions,
  ): Promise<StorageObjectInfo> {
    return guard("put", async () => {
      const finalPath = await prepareDestination(area, key);
      const temp = path.join(
        path.dirname(finalPath),
        `${TEMP_PREFIX}${randomUUID()}`,
      );

      try {
        await pipeline(
          toReadable(source),
          io.createWriteStream(temp, { flags: "wx", mode: FILE_MODE }),
        );

        if (writeOptions?.overwrite) {
          await io.rename(temp, finalPath);
        } else {
          try {
            // link() fails if the name is taken, which makes "do not overwrite" atomic.
            await io.link(temp, finalPath);
          } catch (error) {
            if (hasCode(error, "EEXIST")) {
              throw new StorageAlreadyExistsError(area, key);
            }
            throw error;
          }
          await io.unlink(temp).catch(() => undefined);
        }
      } catch (error) {
        await io.unlink(temp).catch(() => undefined);
        throw error;
      }

      return infoFor(area, key, finalPath);
    });
  }

  async function listDirectory(
    directory: string,
    keyParts: string[],
    keys: string[],
  ): Promise<void> {
    const entries = await io.readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      // Skips temporary files, symlinks and anything that is not a valid key segment.
      if (entry.isSymbolicLink() || !isValidStorageSegment(entry.name)) continue;
      const parts = [...keyParts, entry.name];
      if (entry.isDirectory()) {
        await listDirectory(path.join(directory, entry.name), parts, keys);
      } else if (entry.isFile()) {
        keys.push(parts.join("/"));
      }
    }
  }

  return {
    async ensureReady() {
      await guard("ensureReady", async () => {
        for (const area of STORAGE_AREAS) {
          const dir = areaDir(area);
          await io.mkdir(dir, { recursive: true, mode: DIR_MODE });
          try {
            await io.access(dir, fs.constants.R_OK | fs.constants.W_OK);
          } catch (error) {
            throw new StorageIoError(
              `ensureReady (the "${area}" area is not readable and writable)`,
              error,
            );
          }
        }
      });
    },

    put: putObject,

    async getStream(area, key) {
      return guard("getStream", async () => {
        const found = await locate(area, key);
        if (!found) throw new StorageNotFoundError(area, key);
        return io.createReadStream(found.real);
      });
    },

    async stat(area, key) {
      return guard("stat", async () => {
        const found = await locate(area, key);
        return found ? infoFor(area, key, found.real) : null;
      });
    },

    async exists(area, key) {
      return guard("exists", async () => (await locate(area, key)) !== null);
    },

    async delete(area, key) {
      return guard("delete", async () => {
        const found = await locate(area, key);
        if (!found) return false;
        try {
          await io.unlink(found.real);
        } catch (error) {
          if (hasCode(error, "ENOENT")) return false;
          throw error;
        }
        return true;
      });
    },

    async move(from: StorageLocation, to: StorageLocation, writeOptions) {
      return guard("move", async () => {
        // Validate both locations before touching the disk.
        targetPath(from.area, from.key);
        targetPath(to.area, to.key);

        const source = await locate(from.area, from.key);
        if (!source) throw new StorageNotFoundError(from.area, from.key);
        const finalPath = await prepareDestination(to.area, to.key);

        try {
          if (writeOptions?.overwrite) {
            await io.rename(source.real, finalPath);
          } else {
            try {
              await io.link(source.real, finalPath);
            } catch (error) {
              if (hasCode(error, "EEXIST")) {
                throw new StorageAlreadyExistsError(to.area, to.key);
              }
              throw error;
            }
            await io.unlink(source.real);
          }
        } catch (error) {
          if (error instanceof StorageError) throw error;
          if (!hasCode(error, "EXDEV")) throw error;
          // The two areas are on different drives: copy, then remove the source.
          await putObject(
            to.area,
            to.key,
            io.createReadStream(source.real),
            writeOptions,
          );
          await io.unlink(source.real);
        }

        return infoFor(to.area, to.key, finalPath);
      });
    },

    async list(area, prefix = "") {
      return guard("list", async () => {
        assertArea(area);
        assertValidStoragePrefix(prefix);

        let areaReal: string;
        try {
          areaReal = await io.realpath(areaDir(area));
        } catch (error) {
          if (hasCode(error, "ENOENT", "ENOTDIR")) return [];
          throw error;
        }

        const keyParts = prefix === "" ? [] : prefix.split("/");
        const start = path.join(areaDir(area), ...keyParts);

        let startReal: string;
        try {
          startReal = await io.realpath(start);
        } catch (error) {
          if (hasCode(error, "ENOENT", "ENOTDIR")) return [];
          throw error;
        }
        if (!isInside(areaReal, startReal)) {
          throw new StorageInvalidKeyError("resolves outside the storage area");
        }
        if (!(await io.lstat(startReal)).isDirectory()) return [];

        const keys: string[] = [];
        await listDirectory(startReal, keyParts, keys);
        return keys.sort();
      });
    },
  };
}