import {
  GALLERY_STATUSES,
  PHOTO_PROCESSING_STATUSES,
  PHOTO_STATUSES,
  type GalleryStatus,
  type PhotoProcessingStatus,
  type PhotoStatus,
} from "@coconaesh/types";
import { describe, expect, it } from "vitest";
import {
  checkProcessingStatusChange,
  restoreArchivedGallery,
  restoreArchivedPhoto,
  transitionGalleryStatus,
  transitionPhotoStatus,
  type GalleryPublicationState,
  type PhotoPublicationState,
} from "./publication.rules.js";

const NOW = new Date("2026-12-05T10:00:00.000Z");
const EARLIER = new Date("2026-11-01T09:00:00.000Z");
const EARLIEST = new Date("2026-10-01T08:00:00.000Z");

function photo(overrides: Partial<PhotoPublicationState> = {}): PhotoPublicationState {
  return {
    status: "DRAFT",
    processingStatus: "READY",
    publishedAt: null,
    archivedAt: null,
    ...overrides,
  };
}

function gallery(overrides: Partial<GalleryPublicationState> = {}): GalleryPublicationState {
  return { status: "DRAFT", publishedAt: null, ...overrides };
}

function changesOf<T>(result: { ok: true; changes: T } | { ok: false }): T {
  if (!result.ok) throw new Error("expected the transition to succeed");
  return result.changes;
}

describe("transitionPhotoStatus", () => {
  it("publishes a READY draft and sets publishedAt to now", () => {
    expect(changesOf(transitionPhotoStatus(photo(), "PUBLISHED", NOW))).toEqual({
      status: "PUBLISHED",
      publishedAt: NOW,
      archivedAt: null,
    });
  });

  it.each<PhotoProcessingStatus>(["PENDING", "PROCESSING", "FAILED"])(
    "refuses to publish a photograph whose processing is %s",
    (processingStatus) => {
      const result = transitionPhotoStatus(photo({ processingStatus }), "PUBLISHED", NOW);
      expect(result).toMatchObject({ ok: false, code: "PHOTO_NOT_READY" });
    },
  );

  it("returns a published photograph to draft and clears both timestamps", () => {
    const current = photo({ status: "PUBLISHED", publishedAt: EARLIER });
    expect(changesOf(transitionPhotoStatus(current, "DRAFT", NOW))).toEqual({
      status: "DRAFT",
      publishedAt: null,
      archivedAt: null,
    });
  });

  it("archives a published photograph, keeping publishedAt and setting archivedAt", () => {
    const current = photo({ status: "PUBLISHED", publishedAt: EARLIER });
    expect(changesOf(transitionPhotoStatus(current, "ARCHIVED", NOW))).toEqual({
      status: "ARCHIVED",
      publishedAt: EARLIER,
      archivedAt: NOW,
    });
  });

  it("archives a draft with no publishedAt", () => {
    expect(changesOf(transitionPhotoStatus(photo(), "ARCHIVED", NOW))).toEqual({
      status: "ARCHIVED",
      publishedAt: null,
      archivedAt: NOW,
    });
  });

  it("republishing an archived photograph keeps its original publishedAt and clears archivedAt", () => {
    const current = photo({ status: "ARCHIVED", publishedAt: EARLIEST, archivedAt: EARLIER });
    expect(changesOf(transitionPhotoStatus(current, "PUBLISHED", NOW))).toEqual({
      status: "PUBLISHED",
      publishedAt: EARLIEST,
      archivedAt: null,
    });
  });

  it("publishing a never-published archived photograph sets publishedAt to now", () => {
    const current = photo({ status: "ARCHIVED", publishedAt: null, archivedAt: EARLIER });
    expect(changesOf(transitionPhotoStatus(current, "PUBLISHED", NOW))).toEqual({
      status: "PUBLISHED",
      publishedAt: NOW,
      archivedAt: null,
    });
  });

  it("an archived photograph can be sent back to draft, clearing both timestamps", () => {
    const current = photo({ status: "ARCHIVED", publishedAt: EARLIEST, archivedAt: EARLIER });
    expect(changesOf(transitionPhotoStatus(current, "DRAFT", NOW))).toEqual({
      status: "DRAFT",
      publishedAt: null,
      archivedAt: null,
    });
  });

  it.each(PHOTO_STATUSES)("asking for the current status (%s) changes nothing", (status) => {
    const current = photo({
      status,
      publishedAt: status === "DRAFT" ? null : EARLIEST,
      archivedAt: status === "ARCHIVED" ? EARLIER : null,
    });
    expect(changesOf(transitionPhotoStatus(current, status, NOW))).toEqual({
      status: current.status,
      publishedAt: current.publishedAt,
      archivedAt: current.archivedAt,
    });
  });

  it("does not modify its input", () => {
    const current = photo({ status: "PUBLISHED", publishedAt: EARLIER });
    const snapshot = structuredClone(current);
    transitionPhotoStatus(current, "ARCHIVED", NOW);
    expect(current).toEqual(snapshot);
  });

  it("from every consistent state, always produces values the database CHECK constraints accept", () => {
    // A consistent state is one the rules themselves can reach:
    //   DRAFT     has no timestamps;
    //   PUBLISHED has publishedAt, no archivedAt, and is READY;
    //   ARCHIVED  has archivedAt, and publishedAt only if it was published before.
    const consistentStates: PhotoPublicationState[] = [];
    for (const processingStatus of PHOTO_PROCESSING_STATUSES) {
      consistentStates.push(photo({ status: "DRAFT", processingStatus }));
      for (const publishedAt of [null, EARLIEST]) {
        consistentStates.push(
          photo({ status: "ARCHIVED", processingStatus, publishedAt, archivedAt: EARLIER }),
        );
      }
    }
    consistentStates.push(photo({ status: "PUBLISHED", publishedAt: EARLIEST }));

    for (const current of consistentStates) {
      for (const target of PHOTO_STATUSES) {
        const result = transitionPhotoStatus(current, target, NOW);
        if (!result.ok) continue;
        const next = result.changes;
        if (next.status === "PUBLISHED") {
          expect(next.publishedAt).not.toBeNull();
          expect(current.processingStatus).toBe("READY");
          expect(next.archivedAt).toBeNull();
        }
        if (next.status === "ARCHIVED") expect(next.archivedAt).not.toBeNull();
        if (next.status === "DRAFT") {
          expect(next.publishedAt).toBeNull();
          expect(next.archivedAt).toBeNull();
        }
      }
    }
  });
});

describe("restoreArchivedPhoto", () => {
  it("restores a previously published photograph to PUBLISHED", () => {
    const current = photo({ status: "ARCHIVED", publishedAt: EARLIEST, archivedAt: EARLIER });
    expect(changesOf(restoreArchivedPhoto(current, NOW))).toEqual({
      status: "PUBLISHED",
      publishedAt: EARLIEST,
      archivedAt: null,
    });
  });

  it("restores a photograph that was never published to DRAFT", () => {
    const current = photo({ status: "ARCHIVED", publishedAt: null, archivedAt: EARLIER });
    expect(changesOf(restoreArchivedPhoto(current, NOW))).toEqual({
      status: "DRAFT",
      publishedAt: null,
      archivedAt: null,
    });
  });

  it("refuses to restore a photograph that is not archived", () => {
    expect(restoreArchivedPhoto(photo(), NOW)).toMatchObject({ ok: false, code: "NOT_ARCHIVED" });
  });
});

describe("checkProcessingStatusChange", () => {
  it("lets a published photograph stay READY", () => {
    expect(checkProcessingStatusChange({ status: "PUBLISHED" }, "READY")).toEqual({ ok: true });
  });

  it.each<PhotoProcessingStatus>(["PENDING", "PROCESSING", "FAILED"])(
    "refuses to move a published photograph to %s",
    (next) => {
      expect(checkProcessingStatusChange({ status: "PUBLISHED" }, next)).toMatchObject({
        ok: false,
        code: "PUBLISHED_PHOTO_MUST_STAY_READY",
      });
    },
  );

  it.each<PhotoStatus>(["DRAFT", "ARCHIVED"])(
    "allows any processing change for a %s photograph",
    (status) => {
      for (const next of PHOTO_PROCESSING_STATUSES) {
        expect(checkProcessingStatusChange({ status }, next)).toEqual({ ok: true });
      }
    },
  );
});

describe("transitionGalleryStatus", () => {
  it("publishes a draft and sets publishedAt to now", () => {
    expect(changesOf(transitionGalleryStatus(gallery(), "PUBLISHED", NOW))).toEqual({
      status: "PUBLISHED",
      publishedAt: NOW,
    });
  });

  it("returns a published gallery to draft and clears publishedAt", () => {
    const current = gallery({ status: "PUBLISHED", publishedAt: EARLIER });
    expect(changesOf(transitionGalleryStatus(current, "DRAFT", NOW))).toEqual({
      status: "DRAFT",
      publishedAt: null,
    });
  });

  it("archives a published gallery and keeps publishedAt", () => {
    const current = gallery({ status: "PUBLISHED", publishedAt: EARLIER });
    expect(changesOf(transitionGalleryStatus(current, "ARCHIVED", NOW))).toEqual({
      status: "ARCHIVED",
      publishedAt: EARLIER,
    });
  });

  it("republishing an archived gallery keeps its original publishedAt", () => {
    const current = gallery({ status: "ARCHIVED", publishedAt: EARLIEST });
    expect(changesOf(transitionGalleryStatus(current, "PUBLISHED", NOW))).toEqual({
      status: "PUBLISHED",
      publishedAt: EARLIEST,
    });
  });

  it.each(GALLERY_STATUSES)("asking for the current status (%s) changes nothing", (status) => {
    const current = gallery({ status, publishedAt: status === "DRAFT" ? null : EARLIER });
    expect(changesOf(transitionGalleryStatus(current, status, NOW))).toEqual({
      status: current.status,
      publishedAt: current.publishedAt,
    });
  });

  it("only describes the gallery itself, so archiving never touches its photographs", () => {
    const current = gallery({ status: "PUBLISHED", publishedAt: EARLIER });
    const result = transitionGalleryStatus(current, "ARCHIVED", NOW);
    expect(Object.keys(changesOf(result)).sort()).toEqual(["publishedAt", "status"]);
  });

  it("always produces values the database CHECK constraint accepts", () => {
    for (const from of GALLERY_STATUSES) {
      for (const publishedAt of [null, EARLIEST]) {
        if (from === "PUBLISHED" && publishedAt === null) continue;
        for (const target of GALLERY_STATUSES) {
          const result = transitionGalleryStatus({ status: from, publishedAt }, target, NOW);
          if (result.ok && result.changes.status === "PUBLISHED") {
            expect(result.changes.publishedAt).not.toBeNull();
          }
        }
      }
    }
  });
});

describe("restoreArchivedGallery", () => {
  it("restores to PUBLISHED when it had been published, otherwise to DRAFT", () => {
    expect(
      changesOf(restoreArchivedGallery(gallery({ status: "ARCHIVED", publishedAt: EARLIEST }), NOW)),
    ).toEqual({ status: "PUBLISHED", publishedAt: EARLIEST });
    expect(
      changesOf(restoreArchivedGallery(gallery({ status: "ARCHIVED", publishedAt: null }), NOW)),
    ).toEqual({ status: "DRAFT", publishedAt: null });
  });

  it("refuses to restore a gallery that is not archived", () => {
    expect(restoreArchivedGallery(gallery(), NOW)).toMatchObject({ ok: false, code: "NOT_ARCHIVED" });
  });
});

describe("type coverage", () => {
  it("handles every gallery status", () => {
    const statuses: GalleryStatus[] = [...GALLERY_STATUSES];
    expect(statuses).toHaveLength(3);
  });
});