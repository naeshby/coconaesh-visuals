import type {
  GalleryStatus,
  PhotoProcessingStatus,
  PhotoStatus,
} from "@coconaesh/types";

/**
 * Publication rules for photographs and galleries, as pure functions.
 *
 * They decide which status changes are allowed and which timestamps are set,
 * kept or cleared. They touch no database, so every rule can be tested on its
 * own. The service layer calls them inside a transaction and writes the
 * returned values. The database CHECK constraints (see the Phase 2A.3
 * migration) are a second line of defence for the same rules:
 *
 *   - a PUBLISHED gallery or photograph has a publishedAt;
 *   - a PUBLISHED photograph is READY (its derivatives exist);
 *   - an ARCHIVED photograph has an archivedAt.
 *
 * Rules (owner-approved):
 *   - becoming PUBLISHED sets publishedAt. Restoring an archived item that was
 *     published keeps its original publishedAt;
 *   - returning to DRAFT clears publishedAt (and archivedAt);
 *   - archiving keeps publishedAt, and sets archivedAt for photographs;
 *   - restoring clears archivedAt;
 *   - archiving a gallery never changes its photographs.
 */

export type PublicationErrorCode =
  | "PHOTO_NOT_READY"
  | "PUBLISHED_PHOTO_MUST_STAY_READY"
  | "NOT_ARCHIVED";

export interface PublicationFailure {
  ok: false;
  code: PublicationErrorCode;
  message: string;
}

export type Transition<TChanges> =
  | { ok: true; changes: TChanges }
  | PublicationFailure;

export type Check = { ok: true } | PublicationFailure;

function failure(code: PublicationErrorCode, message: string): PublicationFailure {
  return { ok: false, code, message };
}

// ---------------------------------------------------------------------------
// Photographs
// ---------------------------------------------------------------------------

export interface PhotoPublicationState {
  status: PhotoStatus;
  processingStatus: PhotoProcessingStatus;
  publishedAt: Date | null;
  archivedAt: Date | null;
}

export interface PhotoPublicationChanges {
  status: PhotoStatus;
  publishedAt: Date | null;
  archivedAt: Date | null;
}

/** The values to write when a photograph moves to `target`. Asking for the status it already has changes nothing. */
export function transitionPhotoStatus(
  current: PhotoPublicationState,
  target: PhotoStatus,
  now: Date,
): Transition<PhotoPublicationChanges> {
  if (target === current.status) {
    return {
      ok: true,
      changes: {
        status: current.status,
        publishedAt: current.publishedAt,
        archivedAt: current.archivedAt,
      },
    };
  }

  switch (target) {
    case "PUBLISHED":
      if (current.processingStatus !== "READY") {
        return failure(
          "PHOTO_NOT_READY",
          "A photograph can only be published once its processing is READY.",
        );
      }
      return {
        ok: true,
        changes: {
          status: "PUBLISHED",
          publishedAt: current.publishedAt ?? now,
          archivedAt: null,
        },
      };

    case "DRAFT":
      return {
        ok: true,
        changes: { status: "DRAFT", publishedAt: null, archivedAt: null },
      };

    case "ARCHIVED":
      return {
        ok: true,
        changes: {
          status: "ARCHIVED",
          publishedAt: current.publishedAt,
          archivedAt: now,
        },
      };
  }
}

/**
 * Restoring an archived photograph returns it to where it was: PUBLISHED if it
 * had been published (its publishedAt was kept), otherwise DRAFT.
 */
export function restoreArchivedPhoto(
  current: PhotoPublicationState,
  now: Date,
): Transition<PhotoPublicationChanges> {
  if (current.status !== "ARCHIVED") {
    return failure("NOT_ARCHIVED", "Only an archived photograph can be restored.");
  }
  return transitionPhotoStatus(
    current,
    current.publishedAt === null ? "DRAFT" : "PUBLISHED",
    now,
  );
}

/**
 * A PUBLISHED photograph must stay READY. Processing work on it (regenerating
 * derivatives, for example) must keep it READY, or unpublish it first.
 */
export function checkProcessingStatusChange(
  photo: { status: PhotoStatus },
  next: PhotoProcessingStatus,
): Check {
  if (photo.status === "PUBLISHED" && next !== "READY") {
    return failure(
      "PUBLISHED_PHOTO_MUST_STAY_READY",
      "A published photograph must stay READY. Unpublish it before reprocessing.",
    );
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Galleries
// ---------------------------------------------------------------------------

export interface GalleryPublicationState {
  status: GalleryStatus;
  publishedAt: Date | null;
}

export interface GalleryPublicationChanges {
  status: GalleryStatus;
  publishedAt: Date | null;
}

/** The values to write when a gallery moves to `target`. A gallery has no archivedAt, and its photographs are never touched. */
export function transitionGalleryStatus(
  current: GalleryPublicationState,
  target: GalleryStatus,
  now: Date,
): Transition<GalleryPublicationChanges> {
  if (target === current.status) {
    return {
      ok: true,
      changes: { status: current.status, publishedAt: current.publishedAt },
    };
  }

  switch (target) {
    case "PUBLISHED":
      return {
        ok: true,
        changes: { status: "PUBLISHED", publishedAt: current.publishedAt ?? now },
      };

    case "DRAFT":
      return { ok: true, changes: { status: "DRAFT", publishedAt: null } };

    case "ARCHIVED":
      return {
        ok: true,
        changes: { status: "ARCHIVED", publishedAt: current.publishedAt },
      };
  }
}

/** Restoring an archived gallery returns it to PUBLISHED if it had been published, otherwise DRAFT. */
export function restoreArchivedGallery(
  current: GalleryPublicationState,
  now: Date,
): Transition<GalleryPublicationChanges> {
  if (current.status !== "ARCHIVED") {
    return failure("NOT_ARCHIVED", "Only an archived gallery can be restored.");
  }
  return transitionGalleryStatus(
    current,
    current.publishedAt === null ? "DRAFT" : "PUBLISHED",
    now,
  );
}