import type { PhotoProcessingStatus, PhotoStatus } from "@coconaesh/types";
import { checkProcessingStatusChange } from "../publication/publication.rules.js";
import { staleAfterMs, type PhotoProcessingConfig } from "./photo-processing.config.js";
import { isPermanentFailureCode, type ProcessingFailure } from "./processing-failures.js";

/**
 * Processing rules as pure functions: who may claim a photograph, what a
 * claim, a success, a failure, a sweep or a requeue writes. They touch no
 * database. The repository (batch 4) enforces the same rules atomically in
 * SQL, and integration tests check that the two agree, as with the
 * publication rules and the database CHECK constraints.
 *
 * Attempts:
 *  - an attempt is counted when work is claimed, so a worker that dies is
 *    still counted;
 *  - a photograph never exceeds the maximum number of attempts;
 *  - a requeue deliberately starts a NEW attempt cycle: attempts return to
 *    zero and the next claim is attempt one. It is always an explicit action;
 *  - regenerating a READY photograph also starts a new cycle (attempt one).
 *
 * The previous error is kept when work is claimed again, for diagnosis. A
 * success clears it. A requeue clears it.
 */

export interface ProcessingState {
  status: PhotoStatus;
  processingStatus: PhotoProcessingStatus;
  processingAttempts: number;
  processingErrorCode: string | null;
  processingError: string | null;
  processingStartedAt: Date | null;
}

/**
 * True when work that started at `startedAt` has been running for MORE than the
 * threshold. Exactly at the threshold is not stale. A missing start time is
 * treated as stale so inconsistent rows can be recovered.
 */
export function isStale(
  startedAt: Date | null,
  now: Date,
  config: Pick<PhotoProcessingConfig, "staleAfterMinutes">,
): boolean {
  if (startedAt === null) return true;
  return now.getTime() - startedAt.getTime() > staleAfterMs(config);
}

export type ProcessingRuleCode =
  | "INVALID_PROCESSING_TRANSITION"
  | "PUBLISHED_PHOTO_MUST_STAY_READY";

export type ProcessingCheck =
  | { ok: true }
  | { ok: false; code: ProcessingRuleCode; message: string };

const ALLOWED_TRANSITIONS: Record<PhotoProcessingStatus, readonly PhotoProcessingStatus[]> = {
  PENDING: ["PROCESSING"],
  PROCESSING: ["PROCESSING", "READY", "FAILED"],
  READY: ["PROCESSING"],
  FAILED: ["PROCESSING", "PENDING"],
};

/** Whether a photograph may move to the given processing status. Also applies the publication rule that a PUBLISHED photograph stays READY. */
export function checkProcessingTransition(
  photo: Pick<ProcessingState, "status" | "processingStatus">,
  next: PhotoProcessingStatus,
): ProcessingCheck {
  if (!ALLOWED_TRANSITIONS[photo.processingStatus].includes(next)) {
    return {
      ok: false,
      code: "INVALID_PROCESSING_TRANSITION",
      message: `A photograph cannot move from ${photo.processingStatus} to ${next}.`,
    };
  }
  const published = checkProcessingStatusChange({ status: photo.status }, next);
  if (!published.ok) {
    return { ok: false, code: "PUBLISHED_PHOTO_MUST_STAY_READY", message: published.message };
  }
  return { ok: true };
}

export type ClaimKind = "first_attempt" | "retry" | "reclaim_abandoned";

export type ClaimRefusalReason =
  | "ALREADY_PROCESSING"
  | "ALREADY_READY"
  | "PERMANENT_FAILURE"
  | "ATTEMPTS_EXHAUSTED";

export type ClaimDecision =
  | { ok: true; kind: ClaimKind; attempt: number }
  | { ok: false; reason: ClaimRefusalReason; message: string };

function refuse<R extends string>(reason: R, message: string): { ok: false; reason: R; message: string } {
  return { ok: false, reason, message };
}

/** Whether a photograph may be claimed for processing. */
export function decideClaim(
  state: ProcessingState,
  now: Date,
  config: PhotoProcessingConfig,
): ClaimDecision {
  if (state.processingStatus === "READY") {
    return refuse("ALREADY_READY", "The photograph is already processed. Regenerate it instead.");
  }
  if (state.processingStatus === "PROCESSING" && !isStale(state.processingStartedAt, now, config)) {
    return refuse("ALREADY_PROCESSING", "The photograph is being processed.");
  }
  if (state.processingStatus === "FAILED" && isPermanentFailureCode(state.processingErrorCode)) {
    return refuse(
      "PERMANENT_FAILURE",
      "The photograph failed permanently. Requeue it after the cause is fixed.",
    );
  }
  if (state.processingAttempts >= config.maxAttempts) {
    return refuse(
      "ATTEMPTS_EXHAUSTED",
      `The photograph has used all ${config.maxAttempts} processing attempts.`,
    );
  }

  const kind: ClaimKind =
    state.processingStatus === "PENDING"
      ? "first_attempt"
      : state.processingStatus === "FAILED"
        ? "retry"
        : "reclaim_abandoned";
  return { ok: true, kind, attempt: state.processingAttempts + 1 };
}

export type RegenerationRefusalReason = "NOT_READY" | "PHOTO_PUBLISHED";

export type RegenerationDecision =
  | { ok: true; attempt: 1 }
  | { ok: false; reason: RegenerationRefusalReason; message: string };

/** Whether a READY photograph may be regenerated. */
export function decideRegeneration(state: ProcessingState): RegenerationDecision {
  if (state.processingStatus !== "READY") {
    return refuse("NOT_READY", "Only a READY photograph is regenerated. Others are claimed for processing.");
  }
  if (state.status === "PUBLISHED") {
    return refuse("PHOTO_PUBLISHED", "Unpublish the photograph before regenerating it.");
  }
  return { ok: true, attempt: 1 };
}

export interface ClaimChanges {
  processingStatus: "PROCESSING";
  processingAttempts: number;
  processingStartedAt: Date;
  processingLeaseId: string;
}

/** What a claim writes. The previous error code and message are deliberately not touched. */
export function buildClaimChanges(
  decision: { attempt: number },
  now: Date,
  leaseId: string,
): ClaimChanges {
  return {
    processingStatus: "PROCESSING",
    processingAttempts: decision.attempt,
    processingStartedAt: now,
    processingLeaseId: leaseId,
  };
}

export interface SuccessChanges {
  processingStatus: "READY";
  processedAt: Date;
  processingErrorCode: null;
  processingError: null;
  processingLeaseId: null;
}

/** What a successful run writes. */
export function buildSuccessChanges(now: Date): SuccessChanges {
  return {
    processingStatus: "READY",
    processedAt: now,
    processingErrorCode: null,
    processingError: null,
    processingLeaseId: null,
  };
}

export interface FailureChanges {
  processingStatus: "FAILED";
  processingErrorCode: string;
  processingError: string;
  processingLeaseId: null;
}

/** What a failed run writes. */
export function buildFailureChanges(failure: ProcessingFailure): FailureChanges {
  return {
    processingStatus: "FAILED",
    processingErrorCode: failure.code,
    processingError: failure.message,
    processingLeaseId: null,
  };
}

const ABANDONED_CODE = "PROCESSING_ABANDONED";
const ABANDONED_MESSAGE =
  "Processing was abandoned: the worker stopped before finishing and no attempts remain.";

export interface SweepChanges {
  processingStatus: "FAILED";
  processingErrorCode: string;
  processingError: string | null;
  processingLeaseId: null;
}

export type SweepDecision = { sweep: false } | { sweep: true; changes: SweepChanges };

export function decideSweep(
  state: ProcessingState,
  now: Date,
  config: PhotoProcessingConfig,
): SweepDecision {
  if (
    state.processingStatus !== "PROCESSING" ||
    state.processingAttempts < config.maxAttempts ||
    !isStale(state.processingStartedAt, now, config)
  ) {
    return { sweep: false };
  }

  const hasEarlierError = state.processingErrorCode !== null;
  return {
    sweep: true,
    changes: {
      processingStatus: "FAILED",
      processingErrorCode: state.processingErrorCode ?? ABANDONED_CODE,
      processingError: hasEarlierError ? state.processingError : ABANDONED_MESSAGE,
      processingLeaseId: null,
    },
  };
}

export interface RequeueChanges {
  processingStatus: "PENDING";
  processingAttempts: 0;
  processingErrorCode: null;
  processingError: null;
  processingStartedAt: null;
  processingLeaseId: null;
}

export type RequeueDecision =
  | { ok: true; changes: RequeueChanges }
  | { ok: false; reason: "NOT_FAILED"; message: string };

export function decideRequeue(state: ProcessingState): RequeueDecision {
  if (state.processingStatus !== "FAILED") {
    return refuse(
      "NOT_FAILED",
      "Only a FAILED photograph can be requeued. Stuck PROCESSING work must be swept first.",
    );
  }
  return {
    ok: true,
    changes: {
      processingStatus: "PENDING",
      processingAttempts: 0,
      processingErrorCode: null,
      processingError: null,
      processingStartedAt: null,
      processingLeaseId: null,
    },
  };
}
