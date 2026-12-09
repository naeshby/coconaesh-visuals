import { readFile } from "node:fs/promises";
import path from "node:path";
import { runSummarySchema, type RunSummary } from "./benchmark-run-summary.js";

/**
 * Compares the runs recorded by benchmark-pipeline.ts --results=FILE.
 *
 *   pnpm --filter @coconaesh/api exec tsx src/scripts/summarize-benchmark-runs.ts /abs/path/runs.jsonl
 *
 * Read only. Development tool only.
 */

const round = (value: number, digits = 0): number => Number(value.toFixed(digits));

interface Stat {
  mean: number;
  min: number;
  max: number;
}

function stat(values: number[]): Stat {
  if (values.length === 0) return { mean: 0, min: 0, max: 0 };
  return {
    mean: values.reduce((sum, value) => sum + value, 0) / values.length,
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

const show = (s: Stat, digits = 0): string =>
  `${round(s.mean, digits)} (${round(s.min, digits)}-${round(s.max, digits)})`;

function change(value: number, base: number): string {
  if (base === 0) return "n/a";
  const percent = (value / base - 1) * 100;
  return `${percent > 0 ? "+" : ""}${percent.toFixed(1)}%`;
}

interface Group {
  key: string;
  effort: number;
  quality: number;
  threads: number;
  runs: RunSummary[];
}

async function main(): Promise<void> {
  const argument = process.argv[2];
  if (!argument) throw new Error("Usage: summarize-benchmark-runs.ts <results.jsonl>");
  const file = path.resolve(argument);

  const lines = (await readFile(file, "utf8")).split("\n").filter((line) => line.trim().length > 0);
  if (lines.length === 0) throw new Error(`No runs found in ${file}`);

  const runs = lines.map((line, index) => {
    try {
      return runSummarySchema.parse(JSON.parse(line));
    } catch (error) {
      throw new Error(`Line ${index + 1} is not a valid run summary.`, { cause: error });
    }
  });

  console.log(`Runs: ${runs.length} in ${file}`);
  console.log(`Run order (AVIF effort): ${runs.map((r) => r.avifEffort).join(", ")}`);

  console.log("\nEvery run, in the order it ran");
  console.table(
    runs.map((r, index) => ({
      order: index + 1,
      effort: r.avifEffort,
      quality: r.avifQuality,
      threads: r.threads,
      secPerPhoto: round(r.averageSecondsPerPhoto, 2),
      slowestSec: round(r.slowestPhotoSeconds, 2),
      slowestPhoto: r.slowestPhoto,
      displayAvifMs: round(r.avgDisplayAvifMs),
      avgAvifKB: round(r.avgAvifKB, 1),
      outputMB: round(r.totalOutputMB, 2),
      peakRssMB: round(r.peakRssMB),
      failures: r.failures,
      unchanged: r.allOriginalsUnchanged,
    })),
  );

  const map = new Map<string, Group>();
  for (const run of runs) {
    const key = `${run.avifEffort}|${run.avifQuality}|${run.threads}`;
    const group = map.get(key) ?? {
      key,
      effort: run.avifEffort,
      quality: run.avifQuality,
      threads: run.threads,
      runs: [],
    };
    group.runs.push(run);
    map.set(key, group);
  }
  const groups = [...map.values()].sort((a, b) => a.effort - b.effort);

  const stats = (group: Group) => ({
    secPerPhoto: stat(group.runs.map((r) => r.averageSecondsPerPhoto)),
    slowest: stat(group.runs.map((r) => r.slowestPhotoSeconds)),
    displayMs: stat(group.runs.map((r) => r.avgDisplayAvifMs)),
    avifKB: stat(group.runs.map((r) => r.avgAvifKB)),
    displayKB: stat(group.runs.map((r) => r.avgDisplayAvifKB)),
    outputMB: stat(group.runs.map((r) => r.totalOutputMB)),
    peak: stat(group.runs.map((r) => r.peakRssMB)),
  });

  console.log("\nBy setting: mean (lowest-highest) across that setting's runs");
  console.table(
    groups.map((group) => {
      const s = stats(group);
      return {
        setting: `effort ${group.effort}, q${group.quality}, ${group.threads} threads`,
        runs: group.runs.length,
        secPerPhoto: show(s.secPerPhoto, 2),
        slowestSec: show(s.slowest, 2),
        displayAvifMs: show(s.displayMs),
        avgAvifKB: show(s.avifKB, 1),
        displayAvifKB: show(s.displayKB, 1),
        outputMB: show(s.outputMB, 2),
        peakRssMB: show(s.peak),
        failures: group.runs.reduce((sum, r) => sum + r.failures, 0),
        unchanged: group.runs.every((r) => r.allOriginalsUnchanged),
      };
    }),
  );

  const baseline = groups.find((group) => group.effort === 4);
  if (baseline) {
    const base = stats(baseline);
    console.log("\nChange against effort 4 (mean of runs)");
    console.table(
      groups
        .filter((group) => group !== baseline)
        .map((group) => {
          const s = stats(group);
          return {
            setting: `effort ${group.effort}, q${group.quality}`,
            timePerPhoto: change(s.secPerPhoto.mean, base.secPerPhoto.mean),
            displayAvifTime: change(s.displayMs.mean, base.displayMs.mean),
            avgAvifSize: change(s.avifKB.mean, base.avifKB.mean),
            displayAvifSize: change(s.displayKB.mean, base.displayKB.mean),
            totalOutput: change(s.outputMB.mean, base.outputMB.mean),
            peakMemory: change(s.peak.mean, base.peak.mean),
            timeRangesSeparate:
              s.secPerPhoto.max < base.secPerPhoto.min || s.secPerPhoto.min > base.secPerPhoto.max,
          };
        }),
    );
    console.log(
      "timeRangesSeparate is true when the lowest-to-highest range of seconds per photograph does not overlap effort 4's range. If it is false, the difference is not clearly bigger than run-to-run variation.",
    );
  } else {
    console.log("\nNo effort 4 runs in this file, so there is no comparison against effort 4.");
  }

  const threadValues = new Set(runs.map((r) => r.threads));
  if (threadValues.size > 1) console.log("\nWarning: the runs used different thread counts.");
  if (runs.some((r) => r.failures > 0)) console.log("\nWarning: some runs had failures. See the table above.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});