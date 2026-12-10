import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

/**
 * Records the Sharp and libvips versions the derivative output was reviewed
 * against. This test fails when either differs. It does not mean anything is
 * broken: it means someone must decide whether the new version changes or may
 * materially change the encoded output. If it does, bump PIPELINE_VERSION in
 * pipeline-version.ts. Either way, then update the two constants below.
 */
const REVIEWED_SHARP = "0.35.6";
const REVIEWED_LIBVIPS = "8.18.8";

const ADVICE =
  "The reviewed version changed. Decide whether the new version changes the encoded output; " +
  "if it does or might, bump PIPELINE_VERSION in pipeline-version.ts. Then update this test.";

function installedSharpVersion(): string {
  const entry = createRequire(import.meta.url).resolve("sharp");
  const manifest: unknown = JSON.parse(
    readFileSync(path.join(path.dirname(entry), "..", "package.json"), "utf8"),
  );
  if (typeof manifest === "object" && manifest !== null && "version" in manifest) {
    const version = manifest.version;
    if (typeof version === "string") return version;
  }
  return "unknown";
}

describe("reviewed image library versions", () => {
  it("uses the reviewed version of Sharp", () => {
    expect(installedSharpVersion(), ADVICE).toBe(REVIEWED_SHARP);
  });

  it("uses the reviewed version of libvips", () => {
    expect(sharp.versions.vips, ADVICE).toBe(REVIEWED_LIBVIPS);
  });
});