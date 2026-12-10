import type { PhotoProcessingStatus } from "@coconaesh/types";
import { describe, expect, it } from "vitest";
import {
  defaultPhotoProcessingConfig,
  resolvePhotoProcessingConfig,
} from "./photo-processing.config.js";
import type { ProcessingFailure } from "./processing-failures.js";
import {
  buildClaimChanges,
  buildFailureChanges,
  buildSuccessChanges,
  checkProcessingTransition,
  decideClaim,
  decideRegeneration,
  decideRequeue,
  decideSweep,
  isStale,
  type ProcessingState,
} from "./processing-rules.js";

const config = defaultPhotoProcessingConfig;
const NOW = new Date("2026-12-09T10:00:00.000Z");
const LEASE = "5b1f0a52-7d0e-4a39-8d36-0c1c6a6f2d11";
const minutesAgo = (minutes: number): Date => new Date(NOW.getTime() - minutes * 60_000);

function state(overrides: Partial<ProcessingState> = {}): ProcessingState {
  return {
    status: "DRAFT",
    processingStatus: "PENDING",
    processingAttempts: 0,
    processingErrorCode: null,
    processingError: null,
    processingStartedAt: null,
    ...overrides,
  };
}

describe("isStale", () => {
  it("uses a strict threshold", () => {
    expect(isStale(minutesAgo(10), NOW, config)).toBe(false);
    expect(isStale(new Date(minutesAgo(10).getTime() - 1), NOW, config)).toBe(true);
  });

  it("handles recent and missing start times", () => {
    expect(isStale(minutesAgo(1), NOW, config)).toBe(false);
    expect(isStale(null, NOW, config)).toBe(true);
  });

  it("uses the configured threshold", () => {
    const longer = resolvePhotoProcessingConfig({ staleAfterMinutes: 30 });
    expect(isStale(minutesAgo(20), NOW, longer)).toBe(false);
    expect(isStale(minutesAgo(31), NOW, longer)).toBe(true);
  });
});

describe("decideClaim", () => {
  it("allows a first attempt", () => {
    expect(decideClaim(state(), NOW, config)).toEqual({ ok: true, kind: "first_attempt", attempt: 1 });
  });

  it("allows retry and reclaim decisions", () => {
    expect(decideClaim(state({ processingStatus: "FAILED", processingAttempts: 1, processingErrorCode: "STORAGE_ERROR" }), NOW, config))
      .toEqual({ ok: true, kind: "retry", attempt: 2 });
    expect(decideClaim(state({ processingStatus: "PROCESSING", processingAttempts: 1, processingStartedAt: minutesAgo(11) }), NOW, config))
      .toEqual({ ok: true, kind: "reclaim_abandoned", attempt: 2 });
  });

  it("allows a FAILED photograph with no error code to retry", () => {
    expect(decideClaim(state({ processingStatus: "FAILED", processingAttempts: 1 }), NOW, config))
      .toMatchObject({ ok: true, kind: "retry", attempt: 2 });
  });

  it("refuses busy, READY and exhausted work", () => {
    expect(decideClaim(state({ processingStatus: "PROCESSING", processingAttempts: 1, processingStartedAt: minutesAgo(9) }), NOW, config))
      .toMatchObject({ ok: false, reason: "ALREADY_PROCESSING" });
    expect(decideClaim(state({ processingStatus: "READY" }), NOW, config))
      .toMatchObject({ ok: false, reason: "ALREADY_READY" });
    expect(decideClaim(state({ processingStatus: "FAILED", processingAttempts: 3, processingErrorCode: "STORAGE_ERROR" }), NOW, config))
      .toMatchObject({ ok: false, reason: "ATTEMPTS_EXHAUSTED" });
  });

  it.each(["DECODE_FAILED", "UNSUPPORTED_FORMAT", "ORIGINAL_MISSING"])("refuses permanent code %s", (code) => {
    expect(decideClaim(state({ processingStatus: "FAILED", processingAttempts: 1, processingErrorCode: code }), NOW, config))
      .toMatchObject({ ok: false, reason: "PERMANENT_FAILURE" });
  });

  it("honours a configured attempt limit", () => {
    const one = resolvePhotoProcessingConfig({ maxAttempts: 1 });
    expect(decideClaim(state(), NOW, one)).toMatchObject({ ok: true, attempt: 1 });
    expect(decideClaim(state({ processingStatus: "FAILED", processingAttempts: 1, processingErrorCode: "STORAGE_ERROR" }), NOW, one))
      .toMatchObject({ ok: false, reason: "ATTEMPTS_EXHAUSTED" });
  });
});

describe("decideRegeneration", () => {
  it("allows READY draft and archived photographs as attempt one", () => {
    expect(decideRegeneration(state({ processingStatus: "READY" }))).toEqual({ ok: true, attempt: 1 });
    expect(decideRegeneration(state({ status: "ARCHIVED", processingStatus: "READY" }))).toEqual({ ok: true, attempt: 1 });
  });

  it("refuses published photographs and non-READY photographs", () => {
    expect(decideRegeneration(state({ status: "PUBLISHED", processingStatus: "READY" })))
      .toMatchObject({ ok: false, reason: "PHOTO_PUBLISHED" });
  });

  it.each(["PENDING", "PROCESSING", "FAILED"] as const)("refuses %s", (processingStatus) => {
    expect(decideRegeneration(state({ processingStatus }))).toMatchObject({ ok: false, reason: "NOT_READY" });
  });
});

describe("decideSweep", () => {
  it("fails exhausted stale work", () => {
    const stuck = state({ processingStatus: "PROCESSING", processingAttempts: 3, processingStartedAt: minutesAgo(11) });
    const decision = decideSweep(stuck, NOW, config);
    expect(decision.sweep).toBe(true);
    if (decision.sweep) {
      expect(decision.changes).toMatchObject({
        processingStatus: "FAILED",
        processingErrorCode: "PROCESSING_ABANDONED",
        processingLeaseId: null,
      });
    }
  });

  it("preserves an earlier error", () => {
    const stuck = state({
      processingStatus: "PROCESSING",
      processingAttempts: 3,
      processingStartedAt: minutesAgo(11),
      processingErrorCode: "STORAGE_ERROR",
      processingError: "Storage failed while processing the photograph.",
    });
    expect(decideSweep(stuck, NOW, config)).toMatchObject({
      sweep: true,
      changes: { processingErrorCode: "STORAGE_ERROR", processingError: "Storage failed while processing the photograph." },
    });
  });

  it("does not sweep work with attempts left or work that is not stale", () => {
    expect(decideSweep(state({ processingStatus: "PROCESSING", processingAttempts: 2, processingStartedAt: minutesAgo(30) }), NOW, config))
      .toEqual({ sweep: false });
    expect(decideSweep(state({ processingStatus: "PROCESSING", processingAttempts: 3, processingStartedAt: minutesAgo(9) }), NOW, config))
      .toEqual({ sweep: false });
  });
});

describe("decideRequeue", () => {
  it("starts a new attempt cycle", () => {
    const failed = state({ processingStatus: "FAILED", processingAttempts: 3, processingErrorCode: "STORAGE_ERROR", processingError: "Storage failed.", processingStartedAt: minutesAgo(30) });
    expect(decideRequeue(failed)).toEqual({
      ok: true,
      changes: {
        processingStatus: "PENDING",
        processingAttempts: 0,
        processingErrorCode: null,
        processingError: null,
        processingStartedAt: null,
        processingLeaseId: null,
      },
    });
  });

  it("allows permanent failure to be requeued", () => {
    expect(decideRequeue(state({ processingStatus: "FAILED", processingAttempts: 1, processingErrorCode: "DECODE_FAILED" })).ok).toBe(true);
  });

  it.each(["PENDING", "PROCESSING", "READY"] as const)("refuses %s", (processingStatus) => {
    expect(decideRequeue(state({ processingStatus }))).toMatchObject({ ok: false, reason: "NOT_FAILED" });
  });
});

describe("change builders", () => {
  it("builds a claim and preserves the earlier error", () => {
    const changes = buildClaimChanges({ attempt: 2 }, NOW, LEASE);
    expect(changes).toEqual({ processingStatus: "PROCESSING", processingAttempts: 2, processingStartedAt: NOW, processingLeaseId: LEASE });
  });

  it("builds success and failure changes", () => {
    expect(buildSuccessChanges(NOW)).toEqual({
      processingStatus: "READY", processedAt: NOW, processingErrorCode: null, processingError: null, processingLeaseId: null,
    });
    const failure: ProcessingFailure = { code: "DECODE_FAILED", kind: "permanent", message: "The image could not be read." };
    expect(buildFailureChanges(failure)).toEqual({
      processingStatus: "FAILED", processingErrorCode: "DECODE_FAILED", processingError: "The image could not be read.", processingLeaseId: null,
    });
  });
});

describe("checkProcessingTransition", () => {
  const allowed: Array<[PhotoProcessingStatus, PhotoProcessingStatus]> = [
    ["PENDING", "PROCESSING"], ["FAILED", "PROCESSING"], ["PROCESSING", "PROCESSING"],
    ["READY", "PROCESSING"], ["PROCESSING", "READY"], ["PROCESSING", "FAILED"], ["FAILED", "PENDING"],
  ];
  it.each(allowed)("allows %s to %s for an unpublished photograph", (from, to) => {
    expect(checkProcessingTransition(state({ processingStatus: from }), to)).toEqual({ ok: true });
  });

  it("refuses invalid transitions and keeping a PUBLISHED photograph out of READY", () => {
    expect(checkProcessingTransition(state({ processingStatus: "PENDING" }), "READY"))
      .toMatchObject({ ok: false, code: "INVALID_PROCESSING_TRANSITION" });
    expect(checkProcessingTransition(state({ status: "PUBLISHED", processingStatus: "READY" }), "PROCESSING"))
      .toMatchObject({ ok: false, code: "PUBLISHED_PHOTO_MUST_STAY_READY" });
  });
});
