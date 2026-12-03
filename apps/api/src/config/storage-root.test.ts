import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { REPO_ROOT } from "./paths.js";
import { resolveStorageRoot } from "./storage-root.js";

describe("resolveStorageRoot", () => {
  const repoRoot = path.resolve("/home/user/Projects/coconaesh-visuals");

  it("resolves a relative path against the repository root", () => {
    expect(resolveStorageRoot("./storage", repoRoot)).toBe(
      path.join(repoRoot, "storage"),
    );
    expect(resolveStorageRoot("storage", repoRoot)).toBe(
      path.join(repoRoot, "storage"),
    );
  });

  it("resolves a relative path that climbs out of the repository", () => {
    expect(resolveStorageRoot("../photo-storage", repoRoot)).toBe(
      path.resolve("/home/user/Projects/photo-storage"),
    );
  });

  it("keeps an absolute path and tidies it", () => {
    expect(resolveStorageRoot("/var/lib/coconaesh/storage/", repoRoot)).toBe(
      path.resolve("/var/lib/coconaesh/storage"),
    );
    expect(resolveStorageRoot("/data/../data/storage", repoRoot)).toBe(
      path.resolve("/data/storage"),
    );
  });

  it("does not depend on the current working directory", () => {
    const before = resolveStorageRoot("./storage", repoRoot);
    const originalCwd = process.cwd();
    process.chdir(path.resolve("/"));
    try {
      expect(resolveStorageRoot("./storage", repoRoot)).toBe(before);
    } finally {
      process.chdir(originalCwd);
    }
  });
});

describe("REPO_ROOT", () => {
  it("points at the repository root", () => {
    expect(existsSync(path.join(REPO_ROOT, "pnpm-workspace.yaml"))).toBe(true);
    expect(existsSync(path.join(REPO_ROOT, "prisma", "schema.prisma"))).toBe(true);
  });
});