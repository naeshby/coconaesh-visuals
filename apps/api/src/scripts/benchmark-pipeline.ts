import { createHash } from "node:crypto";
import { appendFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { performance } from "node:perf_hooks";
import sharp from "sharp";
import {
  API_PACKAGE_ROOT,
  applySharpRuntimeSettings,
  createTextWatermarkRenderer,
  processImage,
  resolveImageProcessingConfig,
  type ImageProcessingConfig,
} from "../modules/image-processing/index.js";
import type { RunSummary } from "./benchmark-run-summary.js";

/**
 * Measures the image pipeline on real photographs.
 *
 *   pnpm --filter @coconaesh/api exec tsx src/scripts/benchmark-pipeline.ts ~/bench-photos
 *   ... ~/bench-photos --threads=1
 *   ... ~/bench-photos --detail
 *   ... ~/bench-photos --write
 *   ... ~/bench-photos --avif-effort=3 --avif-quality=55 --write --quiet --results=/abs/path/runs.jsonl
 *
 * The photographs are only read, never changed. Each file is hashed before and
 * after to prove it. The options only override the defaults for this run; the
 * production configuration is not touched. Development tool only.
 */

interface Options {
  directory: string;
  threads: number | undefined;
  avifEffort: number | undefined;
  avifQuality: number | undefined;
  write: boolean;
  detail: boolean;
  quiet: boolean;
  resultsPath: string | undefined;
}

function parseWholeNumber(arg: string, prefix: string, min: number, max: number): number {
  const value = Number(arg.slice(prefix.length));
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${prefix.slice(0, -1)} must be a whole number from ${min} to ${max}.`);
  }
  return value;
}

function parseArgs(argv: string[]): Options {
  let directory: string | undefined;
  let threads: number | undefined;
  let avifEffort: number | undefined;
  let avifQuality: number | undefined;
  let write = false;
  let detail = false;
  let quiet = false;
  let resultsPath: string | undefined;

  for (const arg of argv) {
    if (arg === "--write") {
      write = true;
    } else if (arg === "--detail") {
      detail = true;
    } else if (arg === "--quiet") {
      quiet = true;
    } else if (arg.startsWith("--threads=")) {
      threads = parseWholeNumber(arg, "--threads=", 1, 16);
    } else if (arg.startsWith("--avif-effort=")) {
      avifEffort = parseWholeNumber(arg, "--avif-effort=", 0, 9);
    } else if (arg.startsWith("--avif-quality=")) {
      avifQuality = parseWholeNumber(arg, "--avif-quality=", 1, 100);
    } else if (arg.startsWith("--results=")) {
      const value = arg.slice("--results=".length);
      if (value.length === 0) throw new Error("--results needs a file path.");
      resultsPath = path.resolve(value);
    } else if (arg.startsWith("--")) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      directory = arg;
    }
  }

  if (!directory) {
    throw new Error(
      "Usage: benchmark-pipeline.ts <directory> [--threads=N] [--avif-effort=N] [--avif-quality=N] [--detail] [--write] [--quiet] [--results=FILE]",
    );
  }
  return {
    directory: path.resolve(directory),
    threads,
    avifEffort,
    avifQuality,
    write,
    detail,
    quiet,
    resultsPath,
  };
}

function sha256(data: Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

const MB = 1024 * 1024;
const round = (value: number, digits = 0): number => Number(value.toFixed(digits));

function mean(values: number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

function startPeakSampler(): { stop: () => number } {
  let peak = process.memoryUsage.rss();
  const timer = setInterval(() => {
    const rss = process.memoryUsage.rss();
    if (rss > peak) peak = rss;
  }, 20);
  return {
    stop: () => {
      clearInterval(timer);
      return Math.max(peak, process.memoryUsage.rss());
    },
  };
}

const EXTENSIONS: Record<string, string> = { AVIF: "avif", WEBP: "webp", JPEG: "jpg" };

interface DerivativeResult {
  variant: string;
  format: string;
  width: number;
  height: number;
  bytes: number;
  ms: number;
}

interface FileResult {
  file: string;
  inputBytes: number;
  stored: string;
  displayed: string;
  orientation: number;
  hadIcc: boolean;
  factsMs: number;
  totalMs: number;
  outputBytes: number;
  startRssMb: number;
  peakRssMb: number;
  unchanged: boolean;
  derivatives: DerivativeResult[];
}

async function warmUp(
  config: ImageProcessingConfig,
  renderer: ReturnType<typeof createTextWatermarkRenderer>,
): Promise<void> {
  const buffer = await sharp({
    create: { width: 1200, height: 800, channels: 3, background: "#808080" },
  })
    .jpeg()
    .toBuffer();
  const processed = await processImage(buffer, { config, watermark: renderer });
  const iterator = processed.derivatives;
  for (;;) {
    const next = await iterator.next();
    if (next.done) break;
  }
}

async function benchmarkFile(
  filePath: string,
  config: ImageProcessingConfig,
  renderer: ReturnType<typeof createTextWatermarkRenderer>,
  outputDir: string | undefined,
): Promise<FileResult> {
  const file = path.basename(filePath);
  const original = await readFile(filePath);
  const hashBefore = sha256(original);

  const startRss = process.memoryUsage.rss();
  const sampler = startPeakSampler();

  const factsStart = performance.now();
  const processed = await processImage(original, { config, watermark: renderer });
  const factsMs = performance.now() - factsStart;

  const derivatives: DerivativeResult[] = [];
  let derivativeMs = 0;
  const iterator = processed.derivatives;
  for (;;) {
    const start = performance.now();
    const next = await iterator.next();
    const ms = performance.now() - start;
    if (next.done) break;
    derivativeMs += ms;

    const derivative = next.value;
    derivatives.push({
      variant: derivative.variant,
      format: derivative.format,
      width: derivative.width,
      height: derivative.height,
      bytes: derivative.sizeBytes,
      ms,
    });

    // Writing is outside the timed section: ms and derivativeMs exclude it.
    if (outputDir) {
      const extension = EXTENSIONS[derivative.format] ?? "bin";
      const name = `${path.parse(file).name}-${derivative.variant.toLowerCase()}.${extension}`;
      await writeFile(path.join(outputDir, name), derivative.data);
    }
  }

  const peakRss = sampler.stop();
  const hashAfter = sha256(await readFile(filePath));
  const { facts } = processed;

  return {
    file,
    inputBytes: original.length,
    stored: `${facts.storedWidth}x${facts.storedHeight}`,
    displayed: `${facts.width}x${facts.height}`,
    orientation: facts.orientation,
    hadIcc: facts.hadIccProfile,
    factsMs,
    totalMs: factsMs + derivativeMs,
    outputBytes: derivatives.reduce((sum, item) => sum + item.bytes, 0),
    startRssMb: startRss / MB,
    peakRssMb: peakRss / MB,
    unchanged: hashBefore === hashAfter,
    derivatives,
  };
}

async function main(): Promise<void> {
  const startedAt = new Date().toISOString();
  const options = parseArgs(process.argv.slice(2));

  // Overrides apply to this run only. Anything not given keeps the production default.
  const runtimeOverride =
    options.threads === undefined ? {} : { runtime: { libvipsThreads: options.threads } };
  const avifOverride = {
    ...(options.avifEffort === undefined ? {} : { effort: options.avifEffort }),
    ...(options.avifQuality === undefined ? {} : { quality: options.avifQuality }),
  };
  const encodingOverride =
    Object.keys(avifOverride).length === 0 ? {} : { encoding: { avif: avifOverride } };
  const config = resolveImageProcessingConfig({ ...runtimeOverride, ...encodingOverride });

  const { threads } = applySharpRuntimeSettings(config.runtime);
  const renderer = createTextWatermarkRenderer(config.watermark);
  const avifEffort = config.encoding.avif.effort;
  const avifQuality = config.encoding.avif.quality;

  const names = (await readdir(options.directory)).filter((name) => /\.jpe?g$/i.test(name)).sort();
  if (names.length === 0) throw new Error(`No JPEG files found in ${options.directory}`);

  let outputDir: string | undefined;
  if (options.write) {
    outputDir = path.resolve(
      API_PACKAGE_ROOT,
      "../../storage/temporary/benchmark-output",
      `avif-e${avifEffort}-q${avifQuality}`,
    );
    await mkdir(outputDir, { recursive: true });
  }

  if (options.quiet) {
    console.log(`Node ${process.version}, sharp ${sharp.versions.sharp}`);
  } else {
    console.log(`Node ${process.version}, libvips ${JSON.stringify(sharp.versions)}`);
  }
  console.log(
    `AVIF effort ${avifEffort}, AVIF quality ${avifQuality}, threads: ${threads}, photographs at a time: 1, files: ${names.length}, writing outputs: ${options.write}`,
  );
  await warmUp(config, renderer);

  const results: FileResult[] = [];
  const failures: { file: string; message: string }[] = [];
  const overallSampler = startPeakSampler();

  for (const name of names) {
    try {
      results.push(await benchmarkFile(path.join(options.directory, name), config, renderer, outputDir));
    } catch (error) {
      failures.push({ file: name, message: error instanceof Error ? error.message : String(error) });
    }
  }
  const overallPeak = overallSampler.stop();

  if (!options.quiet) {
    console.log("\nPer photograph");
    console.table(
      results.map((r) => ({
        file: r.file,
        inputMB: round(r.inputBytes / MB, 1),
        stored: r.stored,
        displayed: r.displayed,
        orientation: r.orientation,
        icc: r.hadIcc,
        factsMs: round(r.factsMs),
        totalMs: round(r.totalMs),
        outputKB: round(r.outputBytes / 1024),
        startRssMB: round(r.startRssMb),
        peakRssMB: round(r.peakRssMb),
        originalUnchanged: r.unchanged,
      })),
    );
  }

  const allDerivatives = results.flatMap((r) => r.derivatives);

  if (!options.quiet) {
    const groups = new Map<string, DerivativeResult[]>();
    for (const item of allDerivatives) {
      const key = `${item.variant} ${item.format}`;
      const list = groups.get(key) ?? [];
      list.push(item);
      groups.set(key, list);
    }
    console.log("\nPer derivative kind");
    console.table(
      [...groups.entries()].map(([key, list]) => ({
        kind: key,
        count: list.length,
        avgMs: round(mean(list.map((i) => i.ms))),
        maxMs: round(Math.max(...list.map((i) => i.ms))),
        avgKB: round(mean(list.map((i) => i.bytes)) / 1024),
        maxKB: round(Math.max(...list.map((i) => i.bytes)) / 1024),
      })),
    );
  }

  if (options.detail && !options.quiet) {
    console.log("\nEvery derivative");
    console.table(
      results.flatMap((r) =>
        r.derivatives.map((d) => ({
          file: r.file,
          variant: d.variant,
          format: d.format,
          size: `${d.width}x${d.height}`,
          KB: round(d.bytes / 1024),
          ms: round(d.ms),
        })),
      ),
    );
  }

  const select = (variant: string, format: string): DerivativeResult[] =>
    allDerivatives.filter((d) => d.variant === variant && d.format === format);
  const displayAvif = select("WATERMARKED_DISPLAY", "AVIF");
  const thumbnailAvif = select("WATERMARKED_THUMBNAIL", "AVIF");
  const allAvif = allDerivatives.filter((d) => d.format === "AVIF");

  let slowest: FileResult | undefined;
  for (const result of results) {
    if (!slowest || result.totalMs > slowest.totalMs) slowest = result;
  }

  const totalMs = results.reduce((sum, r) => sum + r.totalMs, 0);
  const outputBytes = results.reduce((sum, r) => sum + r.outputBytes, 0);
  const inputBytes = results.reduce((sum, r) => sum + r.inputBytes, 0);
  const averageMs = results.length === 0 ? 0 : totalMs / results.length;
  const allUnchanged = results.every((r) => r.unchanged);

  console.log("\nTotals");
  console.table([
    {
      photographs: results.length,
      totalSeconds: round(totalMs / 1000, 1),
      averageSecondsPerPhoto: round(averageMs / 1000, 2),
      slowestPhotoSeconds: round((slowest?.totalMs ?? 0) / 1000, 2),
      inputMB: round(inputBytes / MB, 1),
      outputMB: round(outputBytes / MB, 2),
      peakRssMB: round(overallPeak / MB),
      allOriginalsUnchanged: allUnchanged,
    },
  ]);
  if (!options.quiet && results.length > 0) {
    console.log(
      `Projection (arithmetic on the average, not a measurement): 500 photographs would take about ${round(
        (averageMs * 500) / 60_000,
        1,
      )} minutes at this thread count.`,
    );
  }

  if (failures.length > 0) {
    console.log("\nFailures");
    console.table(failures);
    process.exitCode = 1;
  }
  if (outputDir) console.log(`Outputs written to ${outputDir}`);

  if (options.resultsPath) {
    const summary: RunSummary = {
      startedAt,
      avifEffort,
      avifQuality,
      threads,
      files: results.length,
      failures: failures.length,
      failedFiles: failures.map((f) => f.file),
      totalSeconds: round(totalMs / 1000, 2),
      averageSecondsPerPhoto: round(averageMs / 1000, 3),
      slowestPhotoSeconds: round((slowest?.totalMs ?? 0) / 1000, 3),
      slowestPhoto: slowest?.file ?? "",
      avgDisplayAvifMs: round(mean(displayAvif.map((d) => d.ms)), 1),
      avgThumbnailAvifMs: round(mean(thumbnailAvif.map((d) => d.ms)), 1),
      avgDisplayAvifKB: round(mean(displayAvif.map((d) => d.bytes)) / 1024, 2),
      avgThumbnailAvifKB: round(mean(thumbnailAvif.map((d) => d.bytes)) / 1024, 2),
      avgAvifKB: round(mean(allAvif.map((d) => d.bytes)) / 1024, 2),
      totalOutputMB: round(outputBytes / MB, 3),
      peakRssMB: round(overallPeak / MB, 1),
      allOriginalsUnchanged: allUnchanged,
    };
    await mkdir(path.dirname(options.resultsPath), { recursive: true });
    await appendFile(options.resultsPath, `${JSON.stringify(summary)}\n`);
    console.log(`Run summary appended to ${options.resultsPath}`);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});