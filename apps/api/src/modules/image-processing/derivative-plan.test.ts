import { describe, expect, it } from "vitest";
import {
  expectedDerivatives,
  planDerivativeWork,
  type ExistingDerivative,
} from "./derivative-plan.js";
import { resolveImageProcessingConfig, type DerivativeSpec } from "./image-processing.config.js";
import { PROCESSING_PROFILE_PATTERN } from "./processing-profile.js";

const config = resolveImageProcessingConfig();
const expected = expectedDerivatives(config);

const MATRIX = [
  "WATERMARKED_THUMBNAIL/AVIF",
  "WATERMARKED_THUMBNAIL/WEBP",
  "WATERMARKED_DISPLAY/AVIF",
  "WATERMARKED_DISPLAY/WEBP",
  "WATERMARKED_LARGE/WEBP",
];

const key = (item: { variant: string; format: string }) => `${item.variant}/${item.format}`;

function currentRows(): ExistingDerivative[] {
  return expected.map((item) => ({
    variant: item.variant,
    format: item.format,
    processingProfile: item.processingProfile,
  }));
}

describe("expectedDerivatives", () => {
  it("lists the configured matrix in order, each with a real profile", () => {
    expect(expected.map(key)).toEqual(MATRIX);
    for (const item of expected) expect(item.processingProfile).toMatch(PROCESSING_PROFILE_PATTERN);
  });

  it("gives every entry a different profile when the pipeline version changes", () => {
    const next = expectedDerivatives(config, { pipelineVersion: 2 });
    next.forEach((item, index) => {
      expect(item.processingProfile).not.toBe(expected[index]?.processingProfile);
    });
  });
});

describe("planDerivativeWork", () => {
  it("reports everything as missing when there are no rows, in matrix order", () => {
    const plan = planDerivativeWork(expected, []);
    expect(plan.missing.map(key)).toEqual(MATRIX);
    expect([plan.extra.length, plan.outdated.length, plan.current.length]).toEqual([0, 0, 0]);
  });

  it("reports everything as current when every row matches", () => {
    const plan = planDerivativeWork(expected, currentRows());
    expect(plan.current).toHaveLength(5);
    expect([plan.missing.length, plan.extra.length, plan.outdated.length]).toEqual([0, 0, 0]);
  });

  it("reports a row outside the matrix as extra", () => {
    const stray: ExistingDerivative = {
      variant: "WATERMARKED_LARGE",
      format: "AVIF",
      processingProfile: "pp1-old",
    };
    const plan = planDerivativeWork(expected, [...currentRows(), stray]);
    expect(plan.extra).toEqual([stray]);
    expect(plan.current).toHaveLength(5);
  });

  it("reports a deleted row as missing", () => {
    const rows = currentRows().filter((row) => key(row) !== "WATERMARKED_DISPLAY/WEBP");
    const plan = planDerivativeWork(expected, rows);
    expect(plan.missing.map(key)).toEqual(["WATERMARKED_DISPLAY/WEBP"]);
    expect(plan.current).toHaveLength(4);
  });

  it("treats a null profile as outdated, with the reason PROFILE_UNKNOWN", () => {
    const rows = currentRows();
    rows[0] = { variant: "WATERMARKED_THUMBNAIL", format: "AVIF", processingProfile: null };
    const plan = planDerivativeWork(expected, rows);
    expect(plan.outdated.map((item) => [key(item.existing), item.reason])).toEqual([
      ["WATERMARKED_THUMBNAIL/AVIF", "PROFILE_UNKNOWN"],
    ]);
    expect(plan.current).toHaveLength(4);
  });

  it("treats a different profile as outdated, with the reason PROFILE_CHANGED", () => {
    const rows = currentRows();
    rows[2] = { variant: "WATERMARKED_DISPLAY", format: "AVIF", processingProfile: "pp1-old" };
    const plan = planDerivativeWork(expected, rows);
    expect(plan.outdated.map((item) => [key(item.existing), item.reason])).toEqual([
      ["WATERMARKED_DISPLAY/AVIF", "PROFILE_CHANGED"],
    ]);
    expect(plan.outdated[0]?.expected.processingProfile).toBe(expected[2]?.processingProfile);
  });

  it("handles a changed matrix: unchanged rows stay current, a resized one is outdated, a dropped one is extra", () => {
    const publicDerivatives: DerivativeSpec[] = [
      { variant: "WATERMARKED_THUMBNAIL", format: "AVIF", longEdge: 480 },
      { variant: "WATERMARKED_THUMBNAIL", format: "WEBP", longEdge: 480 },
      { variant: "WATERMARKED_DISPLAY", format: "AVIF", longEdge: 1800 },
      { variant: "WATERMARKED_DISPLAY", format: "WEBP", longEdge: 1600 },
    ];
    const next = expectedDerivatives(resolveImageProcessingConfig({ publicDerivatives }));
    const plan = planDerivativeWork(next, currentRows());
    expect(plan.current.map(key)).toEqual([
      "WATERMARKED_THUMBNAIL/AVIF",
      "WATERMARKED_THUMBNAIL/WEBP",
      "WATERMARKED_DISPLAY/WEBP",
    ]);
    expect(plan.outdated.map((item) => [key(item.existing), item.reason])).toEqual([
      ["WATERMARKED_DISPLAY/AVIF", "PROFILE_CHANGED"],
    ]);
    expect(plan.extra.map(key)).toEqual(["WATERMARKED_LARGE/WEBP"]);
    expect(plan.missing).toHaveLength(0);
  });

  it("counts only the first row for a variant and format; later ones are extra", () => {
    const rows = currentRows();
    const duplicate: ExistingDerivative = { ...(rows[0] as ExistingDerivative), processingProfile: null };
    const plan = planDerivativeWork(expected, [...rows, duplicate]);
    expect(plan.current).toHaveLength(5);
    expect(plan.extra).toEqual([duplicate]);
    expect(plan.outdated).toHaveLength(0);
  });

  it("uses the first row even when it is outdated and a later one is current", () => {
    const rows = currentRows();
    const stale: ExistingDerivative = { ...(rows[0] as ExistingDerivative), processingProfile: null };
    const plan = planDerivativeWork(expected, [stale, ...rows]);
    expect(plan.outdated).toHaveLength(1);
    expect(plan.extra).toHaveLength(1);
    expect(plan.current).toHaveLength(4);
  });

  it("keeps extra properties of the rows, such as an id", () => {
    const rows = currentRows().map((row, index) => ({
      ...row,
      id: `row-${index}`,
      processingProfile: index === 1 ? null : row.processingProfile,
    }));
    const plan = planDerivativeWork(expected, rows);
    expect(plan.outdated[0]?.existing.id).toBe("row-1");
    expect(plan.current.map((row) => row.id)).toEqual(["row-0", "row-2", "row-3", "row-4"]);
  });

  it("refuses an expected list that contains the same variant and format twice", () => {
    const first = expected[0];
    expect(first).toBeDefined();
    if (first === undefined) return;
    expect(() => planDerivativeWork([first, first], [])).toThrow(TypeError);
  });

  it("does not modify its inputs", () => {
    const frozenExpected = Object.freeze(expected.slice());
    const frozenRows = Object.freeze(currentRows());
    expect(() => planDerivativeWork(frozenExpected, frozenRows)).not.toThrow();
  });
});