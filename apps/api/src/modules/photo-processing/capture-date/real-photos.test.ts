import { existsSync, readdirSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { EARLIEST_CAPTURE_DATE, tomorrowInKolkata } from "./capture-date-rules.js";
import { readCaptureDate } from "./exif-capture-date.js";

/**
 * Runs the reader over real photographs. The files are only read, never written.
 * Assertions use invariants only, and failures report counts, never metadata.
 */
const directory = process.env["COCONAESH_BENCH_PHOTOS"] ?? path.join(os.homedir(), "bench-photos");
const DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

function listPhotos(): string[] {
  try {
    if (!existsSync(directory)) return [];
    return readdirSync(directory)
      .filter((name) => /\.jpe?g$/i.test(name))
      .sort()
      .map((name) => path.join(directory, name));
  } catch {
    return [];
  }
}

const photos = listPhotos();

describe.skipIf(photos.length === 0)("real photographs (skipped when the folder is missing or has no JPEGs)", () => {
  it("gives null or a plausible YYYY-MM-DD for every photograph", async () => {
    const now = new Date();
    const tomorrow = tomorrowInKolkata(now);
    let failures = 0;
    for (const file of photos) {
      const result = readCaptureDate(await readFile(file), { now: () => now });
      const ok =
        result === null ||
        (DATE_FORMAT.test(result) && result >= EARLIEST_CAPTURE_DATE && result <= tomorrow);
      if (!ok) failures += 1;
    }
    expect(failures).toBe(0);
  });

  it("gives the same answer when a photograph is read twice", async () => {
    const now = new Date();
    let differences = 0;
    for (const file of photos) {
      const bytes = await readFile(file);
      if (readCaptureDate(bytes, { now: () => now }) !== readCaptureDate(bytes, { now: () => now })) {
        differences += 1;
      }
    }
    expect(differences).toBe(0);
  });

  it("leaves every photograph unchanged (size and modified time)", async () => {
    const before = await Promise.all(photos.map((file) => stat(file)));
    const now = new Date();
    for (const file of photos) readCaptureDate(await readFile(file), { now: () => now });
    const after = await Promise.all(photos.map((file) => stat(file)));
    let changed = 0;
    for (let i = 0; i < photos.length; i += 1) {
      if (before[i]?.size !== after[i]?.size || before[i]?.mtimeMs !== after[i]?.mtimeMs) changed += 1;
    }
    expect(changed).toBe(0);
  });
});