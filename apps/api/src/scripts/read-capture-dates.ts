import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { readCaptureDate } from "../modules/photo-processing/index.js";

/**
 * Prints the capture date of every JPEG in a folder, one line each:
 *
 *   pnpm --filter @coconaesh/api exec tsx src/scripts/read-capture-dates.ts ~/bench-photos
 *
 * It prints only the file name and the date (or null). The photographs are
 * only read, never changed. Development tool only.
 */
async function main(): Promise<void> {
  const directory = process.argv[2];
  if (directory === undefined) {
    console.error("Usage: read-capture-dates.ts <folder>");
    process.exitCode = 1;
    return;
  }

  let names: string[];
  try {
    names = (await readdir(directory)).filter((name) => /\.jpe?g$/i.test(name)).sort();
  } catch {
    console.error("The folder could not be read.");
    process.exitCode = 1;
    return;
  }

  const now = new Date();
  for (const name of names) {
    try {
      const date = readCaptureDate(await readFile(path.join(directory, name)), { now: () => now });
      console.log(`${name.padEnd(24)} ${date ?? "null"}`);
    } catch {
      console.log(`${name.padEnd(24)} (could not be read)`);
      process.exitCode = 1;
    }
  }
}

await main();