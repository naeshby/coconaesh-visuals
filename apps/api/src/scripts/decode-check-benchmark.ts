/**
 * DEVELOPMENT SCRIPT (Phase 2A.5 batch 3b, evidence gathering). Not used by the app.
 *
 * Compares two ways of proving that an original JPEG fully decodes:
 *   - stats():          Sharp's whole-image statistics pass
 *   - reduced decode:   decode to a small raw buffer (64 px long edge)
 * A full decode is timed too, as a baseline only.
 *
 * Read-only: photographs are read into memory and never written. Truncated
 * copies exist only in memory. Each file is hashed before and after to prove
 * it did not change. No metadata is read or printed.
 *
 * Usage: tsx src/scripts/decode-check-benchmark.ts [directory]
 * The directory defaults to ~/bench-photos.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";

type Method = "stats" | "reduced" | "full";

const METHODS: readonly Method[] = ["stats", "reduced", "full"];
const RUNS = 3;
const REDUCED_EDGE = 64;
const SOURCE_OPTIONS = { failOn: "truncated", limitInputPixels: false } as const;

const CUTS: ReadonlyArray<{ label: string; apply: (bytes: Buffer) => Buffer }> = [
  { label: "intact (control)", apply: (bytes) => bytes },
  { label: "cut at 90%", apply: (bytes) => bytes.subarray(0, Math.floor(bytes.length * 0.9)) },
  { label: "cut at 50%", apply: (bytes) => bytes.subarray(0, Math.floor(bytes.length * 0.5)) },
  { label: "cut at 10%", apply: (bytes) => bytes.subarray(0, Math.floor(bytes.length * 0.1)) },
  { label: "last 2 bytes removed", apply: (bytes) => bytes.subarray(0, bytes.length - 2) },
];

const sha256 = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex");

async function decode(method: Method, bytes: Buffer): Promise<void> {
  const image = sharp(bytes, SOURCE_OPTIONS);
  switch (method) {
    case "stats":
      await image.stats();
      return;
    case "reduced":
      await image
        .resize({ width: REDUCED_EDGE, height: REDUCED_EDGE, fit: "inside" })
        .raw()
        .toBuffer();
      return;
    case "full":
      await image.raw().toBuffer();
      return;
  }
}

async function timeMs(method: Method, bytes: Buffer): Promise<number> {
  const start = process.hrtime.bigint();
  await decode(method, bytes);
  return Number(process.hrtime.bigint() - start) / 1e6;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

async function benchPhoto(bytes: Buffer): Promise<Record<Method, number>> {
  const samples: Record<Method, number[]> = { stats: [], reduced: [], full: [] };
  for (let run = 0; run < RUNS; run += 1) {
    const shift = run % METHODS.length;
    const order = [...METHODS.slice(shift), ...METHODS.slice(0, shift)];
    for (const method of order) samples[method].push(await timeMs(method, bytes));
  }
  return {
    stats: median(samples.stats),
    reduced: median(samples.reduced),
    full: median(samples.full),
  };
}

async function outcome(method: Method, bytes: Buffer): Promise<string> {
  try {
    await decode(method, bytes);
    return "accepted";
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    return `rejected: ${message.replace(/\s+/g, " ").slice(0, 70)}`;
  }
}

const ms = (value: number): string => value.toFixed(0).padStart(8);

async function main(): Promise<void> {
  sharp.cache(false);
  sharp.concurrency(2);

  const directory = process.argv[2] ?? path.join(os.homedir(), "bench-photos");
  const files = readdirSync(directory)
    .filter((name) => /\.jpe?g$/i.test(name))
    .map((name) => ({ name, full: path.join(directory, name), size: statSync(path.join(directory, name)).size }))
    .sort((a, b) => a.size - b.size);

  if (files.length === 0) {
    console.error("No JPEG files found.");
    process.exitCode = 1;
    return;
  }

  const hashesBefore = new Map<string, string>();
  const totals: Record<Method, number> = { stats: 0, reduced: 0, full: 0 };
  let intactRejected = 0;

  const smallest = files[0];
  if (smallest !== undefined) {
    const warm = readFileSync(smallest.full);
    for (const method of METHODS) await decode(method, warm);
  }

  console.log(`Photos: ${files.length}   runs per method: ${RUNS} (median)   threads: 2   cache: off\n`);
  console.log(`${"file".padEnd(28)}${"MB".padStart(7)}${"stats".padStart(9)}${"reduced".padStart(9)}${"full".padStart(9)}  (ms)`);

  for (const file of files) {
    const bytes = readFileSync(file.full);
    hashesBefore.set(file.full, sha256(bytes));
    const result = await benchPhoto(bytes);
    for (const method of METHODS) totals[method] += result[method];
    if ((await outcome("stats", bytes)) !== "accepted" || (await outcome("reduced", bytes)) !== "accepted") {
      intactRejected += 1;
    }
    console.log(
      `${file.name.slice(0, 27).padEnd(28)}${(file.size / 1e6).toFixed(1).padStart(7)}${ms(result.stats)} ${ms(result.reduced)} ${ms(result.full)}`,
    );
  }

  console.log(
    `${"TOTAL".padEnd(28)}${"".padStart(7)}${ms(totals.stats)} ${ms(totals.reduced)} ${ms(totals.full)}`,
  );
  console.log(`Intact photos rejected by stats or reduced decode: ${intactRejected} (expected 0)\n`);

  const largest = files[files.length - 1];
  const samples = smallest === undefined || largest === undefined ? [] : [smallest, largest];
  for (const file of samples) {
    const original = readFileSync(file.full);
    console.log(`Truncation test: ${file.name} (${(file.size / 1e6).toFixed(1)} MB)`);
    for (const cut of CUTS) {
      const damaged = cut.apply(original);
      console.log(`  ${cut.label}`);
      for (const method of METHODS) {
        console.log(`    ${method.padEnd(8)} ${await outcome(method, damaged)}`);
      }
    }
    console.log("");
  }

  let changed = 0;
  for (const [file, before] of hashesBefore) {
    if (sha256(readFileSync(file)) !== before) changed += 1;
  }
  console.log(`Originals changed on disk: ${changed} of ${files.length} (expected 0)`);
  if (changed > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Benchmark failed.");
  process.exitCode = 1;
});