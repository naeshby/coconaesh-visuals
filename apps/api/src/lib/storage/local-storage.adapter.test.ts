import * as fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createLocalStorageAdapter,
  nodeFs,
  type LocalStorageFs,
} from "./local-storage.adapter.js";
import {
  StorageAlreadyExistsError,
  StorageError,
  StorageInvalidAreaError,
  StorageInvalidKeyError,
  StorageIoError,
  StorageNotFoundError,
} from "./storage.errors.js";
import type { StorageAdapter, StorageArea } from "./storage.types.js";

async function readAll(stream: Readable): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

function errnoError(code: string): NodeJS.ErrnoException {
  const error: NodeJS.ErrnoException = new Error(`simulated ${code}`);
  error.code = code;
  return error;
}

describe("local storage adapter", () => {
  let sandbox: string; // holds the storage root plus a folder outside it
  let root: string;
  let outside: string;
  let storage: StorageAdapter;

  beforeEach(async () => {
    sandbox = await fsp.mkdtemp(path.join(os.tmpdir(), "coconaesh-storage-"));
    root = path.join(sandbox, "storage");
    outside = path.join(sandbox, "outside");
    await fsp.mkdir(outside);
    storage = createLocalStorageAdapter({ rootDir: root });
    await storage.ensureReady();
  });

  afterEach(async () => {
    await fsp.rm(sandbox, { recursive: true, force: true });
  });

  function adapterWith(overrides: Partial<LocalStorageFs>): StorageAdapter {
    return createLocalStorageAdapter({
      rootDir: root,
      fs: { ...nodeFs, ...overrides },
    });
  }

  describe("setup", () => {
    it("rejects a relative root directory", () => {
      expect(() => createLocalStorageAdapter({ rootDir: "./storage" })).toThrow(
        /absolute/,
      );
    });

    it("creates the three areas and can be called repeatedly", async () => {
      const fresh = createLocalStorageAdapter({
        rootDir: path.join(sandbox, "fresh", "nested", "storage"),
      });
      await fresh.ensureReady();
      await fresh.ensureReady();

      const entries = await fsp.readdir(
        path.join(sandbox, "fresh", "nested", "storage"),
      );
      expect(entries.sort()).toEqual(["derivatives", "originals", "temporary"]);
    });

    it("reports a root that cannot be created as a storage error without leaking the path", async () => {
      await fsp.writeFile(path.join(sandbox, "a-file"), "x");
      const broken = createLocalStorageAdapter({
        rootDir: path.join(sandbox, "a-file", "storage"),
      });

      const error = await broken.ensureReady().catch((e: unknown) => e);

      expect(error).toBeInstanceOf(StorageIoError);
      expect((error as StorageError).message).not.toContain(sandbox);
    });

    it("rejects an area that is not writable", async () => {
      const adapter = adapterWith({
        access: async () => {
          throw errnoError("EACCES");
        },
      });

      const error = await adapter.ensureReady().catch((e: unknown) => e);

      expect(error).toBeInstanceOf(StorageIoError);
      expect((error as StorageError).message).toContain("originals");
      expect((error as StorageError).message).not.toContain(sandbox);
    });
  });

  describe("normal operations", () => {
    it("stores a buffer and reads it back", async () => {
      const info = await storage.put("originals", "photo.jpg", Buffer.from("hello"));

      expect(info).toMatchObject({
        area: "originals",
        key: "photo.jpg",
        sizeBytes: 5,
      });
      expect(info.modifiedAt).toBeInstanceOf(Date);
      expect(await readAll(await storage.getStream("originals", "photo.jpg"))).toBe(
        "hello",
      );
    });

    it("stores a stream and a Uint8Array", async () => {
      await storage.put("temporary", "from-stream.txt", Readable.from(["abc", "def"]));
      await storage.put("temporary", "from-bytes.txt", new Uint8Array([104, 105]));

      expect(
        await readAll(await storage.getStream("temporary", "from-stream.txt")),
      ).toBe("abcdef");
      expect(
        await readAll(await storage.getStream("temporary", "from-bytes.txt")),
      ).toBe("hi");
    });

    it("stores an empty object", async () => {
      const info = await storage.put("temporary", "empty.bin", Buffer.alloc(0));
      expect(info.sizeBytes).toBe(0);
    });

    it("creates nested folders for nested keys", async () => {
      await storage.put("derivatives", "abc/watermarked/display.webp", Buffer.from("x"));

      expect(await storage.exists("derivatives", "abc/watermarked/display.webp")).toBe(
        true,
      );
    });

    it("keeps areas separate even for the same key", async () => {
      await storage.put("originals", "same.jpg", Buffer.from("original"));
      await storage.put("derivatives", "same.jpg", Buffer.from("derivative"));

      expect(await readAll(await storage.getStream("originals", "same.jpg"))).toBe(
        "original",
      );
      expect(await readAll(await storage.getStream("derivatives", "same.jpg"))).toBe(
        "derivative",
      );
    });

    it("stat reports size and exists reports presence", async () => {
      await storage.put("originals", "a.jpg", Buffer.from("12345"));

      expect((await storage.stat("originals", "a.jpg"))?.sizeBytes).toBe(5);
      expect(await storage.exists("originals", "a.jpg")).toBe(true);
    });

    it("deletes an object and reports whether anything was removed", async () => {
      await storage.put("originals", "a.jpg", Buffer.from("x"));

      expect(await storage.delete("originals", "a.jpg")).toBe(true);
      expect(await storage.exists("originals", "a.jpg")).toBe(false);
      expect(await storage.delete("originals", "a.jpg")).toBe(false);
    });

    it("does not overwrite by default and leaves the original intact", async () => {
      await storage.put("originals", "a.jpg", Buffer.from("first"));

      await expect(
        storage.put("originals", "a.jpg", Buffer.from("second")),
      ).rejects.toBeInstanceOf(StorageAlreadyExistsError);

      expect(await readAll(await storage.getStream("originals", "a.jpg"))).toBe(
        "first",
      );
    });

    it("overwrites only when asked to", async () => {
      await storage.put("originals", "a.jpg", Buffer.from("first"));
      await storage.put("originals", "a.jpg", Buffer.from("second"), {
        overwrite: true,
      });

      expect(await readAll(await storage.getStream("originals", "a.jpg"))).toBe(
        "second",
      );
    });

    it("leaves no temporary files behind after a successful write", async () => {
      await storage.put("originals", "a.jpg", Buffer.from("x"));
      await storage.put("originals", "a.jpg", Buffer.from("y"), { overwrite: true });

      expect(await fsp.readdir(path.join(root, "originals"))).toEqual(["a.jpg"]);
    });

    it("cleans up and reports a storage error when the source stream fails midway", async () => {
      async function* failing() {
        yield Buffer.from("partial");
        throw new Error("source broke");
      }

      const error = await storage
        .put("originals", "broken.jpg", Readable.from(failing()))
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(StorageIoError);
      expect(await fsp.readdir(path.join(root, "originals"))).toEqual([]);
      expect(await storage.exists("originals", "broken.jpg")).toBe(false);
    });
  });

  describe("missing objects", () => {
    it("getStream rejects with StorageNotFoundError", async () => {
      await expect(storage.getStream("originals", "nope.jpg")).rejects.toBeInstanceOf(
        StorageNotFoundError,
      );
    });

    it("stat returns null, exists returns false, delete returns false", async () => {
      expect(await storage.stat("originals", "nope.jpg")).toBeNull();
      expect(await storage.exists("originals", "nope.jpg")).toBe(false);
      expect(await storage.delete("originals", "nope.jpg")).toBe(false);
    });

    it("treats a folder as not being an object", async () => {
      await storage.put("originals", "folder/a.jpg", Buffer.from("x"));

      expect(await storage.exists("originals", "folder")).toBe(false);
      await expect(storage.getStream("originals", "folder")).rejects.toBeInstanceOf(
        StorageNotFoundError,
      );
    });

    it("move rejects when the source is missing", async () => {
      await expect(
        storage.move(
          { area: "temporary", key: "nope.jpg" },
          { area: "originals", key: "nope.jpg" },
        ),
      ).rejects.toBeInstanceOf(StorageNotFoundError);
    });

    it("does not leak the storage root in a not-found message", async () => {
      const error = await storage
        .getStream("originals", "nope.jpg")
        .catch((e: unknown) => e);

      expect((error as StorageError).message).not.toContain(sandbox);
    });
  });

  describe("move", () => {
    it("moves an object between areas", async () => {
      await storage.put("temporary", "upload.jpg", Buffer.from("data"));

      const info = await storage.move(
        { area: "temporary", key: "upload.jpg" },
        { area: "originals", key: "abc/original.jpg" },
      );

      expect(info).toMatchObject({ area: "originals", key: "abc/original.jpg", sizeBytes: 4 });
      expect(await storage.exists("temporary", "upload.jpg")).toBe(false);
      expect(await readAll(await storage.getStream("originals", "abc/original.jpg"))).toBe(
        "data",
      );
    });

    it("refuses to replace an existing destination and keeps the source", async () => {
      await storage.put("temporary", "upload.jpg", Buffer.from("new"));
      await storage.put("originals", "a.jpg", Buffer.from("old"));

      await expect(
        storage.move(
          { area: "temporary", key: "upload.jpg" },
          { area: "originals", key: "a.jpg" },
        ),
      ).rejects.toBeInstanceOf(StorageAlreadyExistsError);

      expect(await storage.exists("temporary", "upload.jpg")).toBe(true);
      expect(await readAll(await storage.getStream("originals", "a.jpg"))).toBe("old");
    });

    it("replaces the destination when overwrite is set", async () => {
      await storage.put("temporary", "upload.jpg", Buffer.from("new"));
      await storage.put("originals", "a.jpg", Buffer.from("old"));

      await storage.move(
        { area: "temporary", key: "upload.jpg" },
        { area: "originals", key: "a.jpg" },
        { overwrite: true },
      );

      expect(await readAll(await storage.getStream("originals", "a.jpg"))).toBe("new");
      expect(await storage.exists("temporary", "upload.jpg")).toBe(false);
    });

    it("falls back to copy and delete when the areas are on different drives", async () => {
      // Only moves of finished objects fail with EXDEV. The adapter's own
      // temporary files live next to their destination, so they are fine.
      const crossDevice = adapterWith({
        link: async (existing, newPath) => {
          if (!String(existing).includes(".tmp-")) throw errnoError("EXDEV");
          return nodeFs.link(existing, newPath);
        },
        rename: async (existing, newPath) => {
          if (!String(existing).includes(".tmp-")) throw errnoError("EXDEV");
          return nodeFs.rename(existing, newPath);
        },
      });
      await storage.put("temporary", "upload.jpg", Buffer.from("data"));

      await crossDevice.move(
        { area: "temporary", key: "upload.jpg" },
        { area: "originals", key: "a.jpg" },
      );

      expect(await readAll(await storage.getStream("originals", "a.jpg"))).toBe("data");
      expect(await storage.exists("temporary", "upload.jpg")).toBe(false);
      expect(await fsp.readdir(path.join(root, "originals"))).toEqual(["a.jpg"]);
    });
  });

  describe("list", () => {
    it("returns sorted keys, optionally under a prefix", async () => {
      await storage.put("derivatives", "b/display.webp", Buffer.from("1"));
      await storage.put("derivatives", "a/thumb.webp", Buffer.from("1"));
      await storage.put("derivatives", "a/display.webp", Buffer.from("1"));

      expect(await storage.list("derivatives")).toEqual([
        "a/display.webp",
        "a/thumb.webp",
        "b/display.webp",
      ]);
      expect(await storage.list("derivatives", "a")).toEqual([
        "a/display.webp",
        "a/thumb.webp",
      ]);
    });

    it("returns an empty list for a missing prefix or a file prefix", async () => {
      await storage.put("derivatives", "a/thumb.webp", Buffer.from("1"));

      expect(await storage.list("derivatives", "missing")).toEqual([]);
      expect(await storage.list("derivatives", "a/thumb.webp")).toEqual([]);
    });

    it("ignores temporary files and names that are not valid keys", async () => {
      await storage.put("originals", "good.jpg", Buffer.from("1"));
      await fsp.writeFile(path.join(root, "originals", ".tmp-leftover"), "x");
      await fsp.writeFile(path.join(root, "originals", "bad name.jpg"), "x");

      expect(await storage.list("originals")).toEqual(["good.jpg"]);
    });
  });

  describe("invalid keys and areas", () => {
    const badKeys = ["../outside/stolen.txt", "/etc/passwd", "a/../../outside/x", "a\\b"];

    it.each(badKeys)("rejects %j for every operation", async (key) => {
      await expect(storage.put("originals", key, Buffer.from("x"))).rejects.toBeInstanceOf(
        StorageInvalidKeyError,
      );
      await expect(storage.getStream("originals", key)).rejects.toBeInstanceOf(
        StorageInvalidKeyError,
      );
      await expect(storage.stat("originals", key)).rejects.toBeInstanceOf(
        StorageInvalidKeyError,
      );
      await expect(storage.exists("originals", key)).rejects.toBeInstanceOf(
        StorageInvalidKeyError,
      );
      await expect(storage.delete("originals", key)).rejects.toBeInstanceOf(
        StorageInvalidKeyError,
      );
      await expect(
        storage.move({ area: "originals", key }, { area: "originals", key: "ok.jpg" }),
      ).rejects.toBeInstanceOf(StorageInvalidKeyError);
      await expect(
        storage.move({ area: "temporary", key: "ok.jpg" }, { area: "originals", key }),
      ).rejects.toBeInstanceOf(StorageInvalidKeyError);
    });

    it("never writes outside the storage root for a traversal attempt", async () => {
      await storage
        .put("originals", "../../outside/stolen.txt", Buffer.from("x"))
        .catch(() => undefined);

      expect(await fsp.readdir(outside)).toEqual([]);
      expect(await fsp.readdir(sandbox)).toEqual(["outside", "storage"]);
    });

    it("rejects an unknown storage area", async () => {
      const bad = "public" as StorageArea;

      await expect(storage.put(bad, "a.jpg", Buffer.from("x"))).rejects.toBeInstanceOf(
        StorageInvalidAreaError,
      );
      await expect(storage.list(bad)).rejects.toBeInstanceOf(StorageInvalidAreaError);
    });

    it("rejects an invalid list prefix", async () => {
      await expect(storage.list("originals", "../outside")).rejects.toBeInstanceOf(
        StorageInvalidKeyError,
      );
    });
  });

  describe("symbolic links", () => {
    it("refuses a symlinked file that points outside the area", async () => {
      await fsp.writeFile(path.join(outside, "secret.txt"), "secret");
      await fsp.symlink(
        path.join(outside, "secret.txt"),
        path.join(root, "originals", "link.txt"),
      );

      await expect(storage.getStream("originals", "link.txt")).rejects.toBeInstanceOf(
        StorageInvalidKeyError,
      );
      await expect(storage.stat("originals", "link.txt")).rejects.toBeInstanceOf(
        StorageInvalidKeyError,
      );
      await expect(storage.delete("originals", "link.txt")).rejects.toBeInstanceOf(
        StorageInvalidKeyError,
      );
      expect(await fsp.readFile(path.join(outside, "secret.txt"), "utf8")).toBe("secret");
    });

    it("refuses to read or write through a symlinked folder that points outside", async () => {
      await fsp.writeFile(path.join(outside, "secret.txt"), "secret");
      await fsp.symlink(outside, path.join(root, "originals", "linkdir"));

      await expect(
        storage.getStream("originals", "linkdir/secret.txt"),
      ).rejects.toBeInstanceOf(StorageInvalidKeyError);
      await expect(
        storage.put("originals", "linkdir/planted.txt", Buffer.from("x")),
      ).rejects.toBeInstanceOf(StorageInvalidKeyError);
      await expect(
        storage.put("originals", "linkdir/new-folder/planted.txt", Buffer.from("x")),
      ).rejects.toBeInstanceOf(StorageInvalidKeyError);

      expect(await fsp.readdir(outside)).toEqual(["secret.txt"]);
    });

    it("does not list symlinks", async () => {
      await fsp.writeFile(path.join(outside, "secret.txt"), "secret");
      await fsp.symlink(outside, path.join(root, "originals", "linkdir"));
      await fsp.symlink(
        path.join(outside, "secret.txt"),
        path.join(root, "originals", "link.txt"),
      );
      await storage.put("originals", "real.jpg", Buffer.from("x"));

      expect(await storage.list("originals")).toEqual(["real.jpg"]);
    });

    it("refuses a list prefix that resolves outside the area", async () => {
      await fsp.symlink(outside, path.join(root, "originals", "linkdir"));

      await expect(storage.list("originals", "linkdir")).rejects.toBeInstanceOf(
        StorageInvalidKeyError,
      );
    });

    it("allows an area folder that is itself a symlink (for example to another drive)", async () => {
      const otherDrive = path.join(sandbox, "other-drive");
      await fsp.mkdir(otherDrive);
      const linkedRoot = path.join(sandbox, "linked-root");
      await fsp.mkdir(linkedRoot);
      await fsp.symlink(otherDrive, path.join(linkedRoot, "originals"));
      const linked = createLocalStorageAdapter({ rootDir: linkedRoot });
      await linked.ensureReady();

      await linked.put("originals", "a.jpg", Buffer.from("data"));

      expect(await readAll(await linked.getStream("originals", "a.jpg"))).toBe("data");
      expect(await fsp.readdir(otherDrive)).toEqual(["a.jpg"]);
    });
  });

  describe("storage failures", () => {
    it("wraps a disk error during put in StorageIoError and cleans up", async () => {
      const failing = adapterWith({
        link: async () => {
          throw errnoError("EIO");
        },
      });

      const error = await failing
        .put("originals", "a.jpg", Buffer.from("x"))
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(StorageIoError);
      expect((error as StorageError).code).toBe("STORAGE_IO_ERROR");
      expect((error as StorageError).cause).toBeInstanceOf(Error);
      expect((error as StorageError).message).not.toContain(sandbox);
      expect(await fsp.readdir(path.join(root, "originals"))).toEqual([]);
    });

    it("wraps a permission error when creating folders", async () => {
      const failing = adapterWith({
        mkdir: async () => {
          throw errnoError("EACCES");
        },
      });

      await expect(
        failing.put("originals", "a.jpg", Buffer.from("x")),
      ).rejects.toBeInstanceOf(StorageIoError);
    });

    it("wraps a failure while deleting", async () => {
      await storage.put("originals", "a.jpg", Buffer.from("x"));
      const failing = adapterWith({
        unlink: async () => {
          throw errnoError("EIO");
        },
      });

      await expect(failing.delete("originals", "a.jpg")).rejects.toBeInstanceOf(
        StorageIoError,
      );
      expect(await storage.exists("originals", "a.jpg")).toBe(true);
    });

    it("wraps a failure while reading metadata", async () => {
      await storage.put("originals", "a.jpg", Buffer.from("x"));
      const failing = adapterWith({
        lstat: async () => {
          throw errnoError("EIO");
        },
      });

      await expect(failing.stat("originals", "a.jpg")).rejects.toBeInstanceOf(
        StorageIoError,
      );
    });

    it("keeps the source when a move fails", async () => {
      await storage.put("temporary", "upload.jpg", Buffer.from("data"));
      const failing = adapterWith({
        link: async () => {
          throw errnoError("EIO");
        },
      });

      await expect(
        failing.move(
          { area: "temporary", key: "upload.jpg" },
          { area: "originals", key: "a.jpg" },
        ),
      ).rejects.toBeInstanceOf(StorageIoError);
      expect(await storage.exists("temporary", "upload.jpg")).toBe(true);
    });
  });
});