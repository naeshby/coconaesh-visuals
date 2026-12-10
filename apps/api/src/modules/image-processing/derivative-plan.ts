import type { PhotoDerivativeFormat, PhotoDerivativeVariant } from "@coconaesh/types";
import type { ImageProcessingConfig } from "./image-processing.config.js";
import { computeProcessingProfile, type ProfileOptions } from "./processing-profile.js";

/** A derivative the current configuration says a photograph should have. */
export interface ExpectedDerivative {
  variant: PhotoDerivativeVariant;
  format: PhotoDerivativeFormat;
  processingProfile: string;
}

/** A derivative row a photograph already has. A null profile means it was made before profiles existed. */
export interface ExistingDerivative {
  variant: PhotoDerivativeVariant;
  format: PhotoDerivativeFormat;
  processingProfile: string | null;
}

/**
 * PROFILE_UNKNOWN: the row has no profile, so nothing proves the file matches
 * today's settings. PROFILE_CHANGED: the row's profile differs from the expected one.
 */
export type OutdatedReason = "PROFILE_UNKNOWN" | "PROFILE_CHANGED";

export interface OutdatedDerivative<T extends ExistingDerivative> {
  expected: ExpectedDerivative;
  existing: T;
  reason: OutdatedReason;
}

export interface DerivativePlan<T extends ExistingDerivative> {
  /** Expected but absent, in the order of the expected list. */
  missing: ExpectedDerivative[];
  /** Present but not expected, or a later duplicate of a key. In row order. */
  extra: T[];
  outdated: Array<OutdatedDerivative<T>>;
  current: T[];
}

const keyOf = (item: { variant: string; format: string }): string => `${item.variant}/${item.format}`;

/** The derivatives the configured matrix expects, each with its current profile. */
export function expectedDerivatives(
  config: ImageProcessingConfig,
  options: ProfileOptions = {},
): ExpectedDerivative[] {
  return config.publicDerivatives.map((spec) => ({
    variant: spec.variant,
    format: spec.format,
    processingProfile: computeProcessingProfile(spec, config, options),
  }));
}

/**
 * Compares a photograph's existing rows with the expected set. Pure: it changes
 * nothing. When several rows share a variant and format, the first row counts
 * and the later ones are extra. Rows keep any extra properties they have (such
 * as an id), so the caller can act on the result directly.
 */
export function planDerivativeWork<T extends ExistingDerivative>(
  expected: readonly ExpectedDerivative[],
  existing: readonly T[],
): DerivativePlan<T> {
  const expectedByKey = new Map<string, ExpectedDerivative>();
  for (const item of expected) {
    const key = keyOf(item);
    if (expectedByKey.has(key)) throw new TypeError(`Duplicate expected derivative ${key}.`);
    expectedByKey.set(key, item);
  }

  const extra: T[] = [];
  const outdated: Array<OutdatedDerivative<T>> = [];
  const current: T[] = [];
  const seen = new Set<string>();
  const matched = new Set<string>();

  for (const row of existing) {
    const key = keyOf(row);
    if (seen.has(key)) {
      extra.push(row);
      continue;
    }
    seen.add(key);

    const wanted = expectedByKey.get(key);
    if (wanted === undefined) {
      extra.push(row);
      continue;
    }
    matched.add(key);

    if (row.processingProfile === null) {
      outdated.push({ expected: wanted, existing: row, reason: "PROFILE_UNKNOWN" });
    } else if (row.processingProfile !== wanted.processingProfile) {
      outdated.push({ expected: wanted, existing: row, reason: "PROFILE_CHANGED" });
    } else {
      current.push(row);
    }
  }

  const missing = expected.filter((item) => !matched.has(keyOf(item)));
  return { missing, extra, outdated, current };
}