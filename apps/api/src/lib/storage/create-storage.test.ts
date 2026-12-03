import * as fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createStorage, type StorageConfig } from "./create-storage.js";

describe("createStorage", () => {
  let sandbox: string;

  beforeEach(async () => {
    sandbox = await fsp.mkdtemp(path.join(os.tmpdir(), "coconaesh-factory-"));
  });

  afterEach(async () => {
    await fsp.rm(sandbox, { recursive: true, force: true });
  });

  it("builds a working local adapter", async () => {
    const storage = createStorage({
      driver: "local",
      rootDir: path.join(sandbox, "storage"),
    });

    await storage.ensureReady();
    await storage.put("originals", "a.jpg", Buffer.from("x"));

    expect(await storage.exists("originals", "a.jpg")).toBe(true);
  });

  it("rejects an unknown driver", () => {
    const config = { driver: "ftp", rootDir: sandbox } as unknown as StorageConfig;

    expect(() => createStorage(config)).toThrow(/Unsupported storage driver/);
  });
});