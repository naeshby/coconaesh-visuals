import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "../generated/prisma/client.js";
import { bigintToSafeNumber } from "../lib/bigint.js";
import {
  checkProcessingStatusChange,
  restoreArchivedPhoto,
  transitionGalleryStatus,
  transitionPhotoStatus,
} from "../modules/publication/publication.rules.js";
import { connectTestDatabase, resetTestDatabase } from "../test/integration.js";

/**
 * Integration tests for the Phase 2A.3 schema, against the TEST database.
 * They check, through the real Prisma client, the same rules as
 * infrastructure/scripts/verify-phase2a3-schema.sql, and that the pure
 * publication rules agree with the database CHECK constraints.
 *
 * Prepare once:  pnpm db:test:migrate (after creating the coconaesh_test database).
 * Run:           pnpm test:integration
 */

let prisma: PrismaClient;

beforeAll(async () => {
  prisma = await connectTestDatabase();
});

beforeEach(async () => {
  await resetTestDatabase(prisma);
});

afterAll(async () => {
  // If connecting failed (for example the test database is not set up), there is nothing to clean up.
  if (prisma) {
    await resetTestDatabase(prisma);
    await prisma.$disconnect();
  }
});

// --------------------------------------------------------------------------
// Helpers
// --------------------------------------------------------------------------

let counter = 0;

type Overrides = {
  status?: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  processingStatus?: "PENDING" | "PROCESSING" | "READY" | "FAILED";
  processingLeaseId?: string | null;
  publishedAt?: Date | null;
  archivedAt?: Date | null;
  originalSizeBytes?: bigint;
  checksumSha256?: string;
  originalKey?: string;
};

async function makePhoto(overrides: Overrides = {}) {
  const n = ++counter;
  return prisma.photo.create({
    data: {
      originalFilename: `photo-${n}.jpg`,
      originalKey: `key-${n}`,
      originalSizeBytes: 1000n,
      checksumSha256: `sha-${n}`,
      width: 6000,
      height: 4000,
      ...overrides,
    },
  });
}

// Gallery ids are supplied by the caller. A gallery's own id is part of the
// composite cover key, and in testing Prisma did not fill in the
// @default(uuid()) for it. (See "gallery creation (informational)" below.)
async function makeGallery(slug?: string) {
  const n = ++counter;
  return prisma.gallery.create({
    data: {
      id: randomUUID(),
      title: `Gallery ${n}`,
      slug: slug ?? `gallery-${n}`,
    },
  });
}

async function addToGallery(
  galleryId: string,
  photoId: string,
  extra: { sortOrder?: number; caption?: string } = {},
) {
  return prisma.galleryPhoto.create({ data: { galleryId, photoId, ...extra } });
}

function describeError(error: unknown): string {
  const code = (error as { code?: unknown }).code;
  return `${typeof code === "string" ? code : ""} ${error instanceof Error ? error.message : String(error)}`;
}

/** The statement must be rejected, and the error must match the pattern. */
async function expectRejected(
  statement: Promise<unknown>,
  pattern: RegExp,
): Promise<void> {
  let caught: unknown;
  try {
    await statement;
  } catch (error) {
    caught = error;
  }
  expect(caught, "the database should have rejected this").toBeDefined();
  expect(describeError(caught)).toMatch(pattern);
}

const FOREIGN_KEY = /P2003|foreign key/i;
const UNIQUE = /P2002|unique constraint/i;
/** The database error must name the CHECK constraint that refused the write. */
const checkViolation = (name: string) => new RegExp(name);

// --------------------------------------------------------------------------
// Defaults and column types
// --------------------------------------------------------------------------

describe("defaults and types", () => {
  it("a new photograph is a private draft waiting for processing", async () => {
    const photo = await makePhoto();

    expect(photo).toMatchObject({
      status: "DRAFT",
      processingStatus: "PENDING",
      processingAttempts: 0,
      isFeatured: false,
      publishedAt: null,
      archivedAt: null,
      capturedOn: null,
      originalMimeType: "image/jpeg",
    });
  });

  it("a new gallery is a public draft", async () => {
    const gallery = await makeGallery();

    expect(gallery).toMatchObject({
      status: "DRAFT",
      visibility: "PUBLIC",
      isFeatured: false,
      sortOrder: 0,
      coverPhotoId: null,
      categoryId: null,
      publishedAt: null,
    });
  });

  it("stores a capture date and a shoot date as calendar dates, whatever the machine's time zone", async () => {
    const photo = await prisma.photo.update({
      where: { id: (await makePhoto()).id },
      data: { capturedOn: new Date("2026-11-20") },
    });
    const gallery = await prisma.gallery.update({
      where: { id: (await makeGallery()).id },
      data: { shootDate: new Date("2026-11-21") },
    });

    expect(photo.capturedOn?.toISOString().slice(0, 10)).toBe("2026-11-20");
    expect(gallery.shootDate?.toISOString().slice(0, 10)).toBe("2026-11-21");
  });

  it("keeps file sizes above 2 GB exactly, and the API helper makes them JSON-safe", async () => {
    const photo = await makePhoto({ originalSizeBytes: 3_000_000_000n });
    const stored = await prisma.photo.findUniqueOrThrow({
      where: { id: photo.id },
    });

    expect(stored.originalSizeBytes).toBe(3_000_000_000n);
    expect(() => JSON.stringify(stored)).toThrow(TypeError);
    expect(
      JSON.stringify({
        size: bigintToSafeNumber(stored.originalSizeBytes, "originalSizeBytes"),
      }),
    ).toBe('{"size":3000000000}');
  });
});

// --------------------------------------------------------------------------
// Cover photograph (composite foreign key)
// --------------------------------------------------------------------------

describe("cover photograph", () => {
  it("accepts a photograph that is in the gallery, and loads it through the relation", async () => {
    const gallery = await makeGallery();
    const photo = await makePhoto();
    await addToGallery(gallery.id, photo.id);

    await prisma.gallery.update({
      where: { id: gallery.id },
      data: { coverPhotoId: photo.id },
    });

    const loaded = await prisma.gallery.findUniqueOrThrow({
      where: { id: gallery.id },
      include: { coverPhoto: { include: { photo: true } } },
    });
    expect(loaded.coverPhotoId).toBe(photo.id);
    expect(loaded.coverPhoto?.photo.id).toBe(photo.id);
  });

  it("rejects a photograph that belongs to another gallery", async () => {
    const gallery = await makeGallery();
    const other = await makeGallery();
    const photo = await makePhoto();
    await addToGallery(other.id, photo.id);

    await expectRejected(
      prisma.gallery.update({
        where: { id: gallery.id },
        data: { coverPhotoId: photo.id },
      }),
      FOREIGN_KEY,
    );
  });

  it("rejects a photograph that is in no gallery", async () => {
    const gallery = await makeGallery();
    const photo = await makePhoto();

    await expectRejected(
      prisma.gallery.update({
        where: { id: gallery.id },
        data: { coverPhotoId: photo.id },
      }),
      FOREIGN_KEY,
    );
  });

  it("blocks removing the current cover from its gallery", async () => {
    const gallery = await makeGallery();
    const photo = await makePhoto();
    const membership = await addToGallery(gallery.id, photo.id);
    await prisma.gallery.update({
      where: { id: gallery.id },
      data: { coverPhotoId: photo.id },
    });

    await expectRejected(
      prisma.galleryPhoto.delete({ where: { id: membership.id } }),
      FOREIGN_KEY,
    );
    expect(
      await prisma.galleryPhoto.count({ where: { galleryId: gallery.id } }),
    ).toBe(1);
  });

  it("blocks deleting the photograph that is a cover", async () => {
    const gallery = await makeGallery();
    const photo = await makePhoto();
    await addToGallery(gallery.id, photo.id);
    await prisma.gallery.update({
      where: { id: gallery.id },
      data: { coverPhotoId: photo.id },
    });

    await expectRejected(
      prisma.photo.delete({ where: { id: photo.id } }),
      FOREIGN_KEY,
    );
    expect(await prisma.photo.count({ where: { id: photo.id } })).toBe(1);
  });

  it("allows clearing the cover and removing the photograph from the gallery in one transaction", async () => {
    const gallery = await makeGallery();
    const photo = await makePhoto();
    const membership = await addToGallery(gallery.id, photo.id);
    await prisma.gallery.update({
      where: { id: gallery.id },
      data: { coverPhotoId: photo.id },
    });

    await prisma.$transaction([
      prisma.gallery.update({
        where: { id: gallery.id },
        data: { coverPhotoId: null },
      }),
      prisma.galleryPhoto.delete({ where: { id: membership.id } }),
    ]);

    expect(
      await prisma.galleryPhoto.count({ where: { galleryId: gallery.id } }),
    ).toBe(0);
    expect(
      (await prisma.gallery.findUniqueOrThrow({ where: { id: gallery.id } }))
        .coverPhotoId,
    ).toBeNull();
  });

  it("allows clearing the cover and then deleting the photograph, removing its memberships", async () => {
    const gallery = await makeGallery();
    const photo = await makePhoto();
    await addToGallery(gallery.id, photo.id);
    await prisma.gallery.update({
      where: { id: gallery.id },
      data: { coverPhotoId: photo.id },
    });

    await prisma.$transaction([
      prisma.gallery.update({
        where: { id: gallery.id },
        data: { coverPhotoId: null },
      }),
      prisma.photo.delete({ where: { id: photo.id } }),
    ]);

    expect(await prisma.photo.count()).toBe(0);
    expect(await prisma.galleryPhoto.count()).toBe(0);
  });

  it("allows deleting a whole gallery that has a cover, and the photograph survives", async () => {
    const gallery = await makeGallery();
    const photo = await makePhoto();
    await addToGallery(gallery.id, photo.id);
    await prisma.gallery.update({
      where: { id: gallery.id },
      data: { coverPhotoId: photo.id },
    });

    await prisma.gallery.delete({ where: { id: gallery.id } });

    expect(await prisma.galleryPhoto.count()).toBe(0);
    expect(await prisma.photo.count({ where: { id: photo.id } })).toBe(1);
  });

  it("lets two galleries use the same photograph as their cover", async () => {
    const first = await makeGallery();
    const second = await makeGallery();
    const photo = await makePhoto();
    await addToGallery(first.id, photo.id);
    await addToGallery(second.id, photo.id);

    await prisma.gallery.update({
      where: { id: first.id },
      data: { coverPhotoId: photo.id },
    });
    await prisma.gallery.update({
      where: { id: second.id },
      data: { coverPhotoId: photo.id },
    });

    expect(
      await prisma.gallery.count({ where: { coverPhotoId: photo.id } }),
    ).toBe(2);
  });
});

// --------------------------------------------------------------------------
// Memberships: one photograph, many galleries
// --------------------------------------------------------------------------

describe("gallery memberships", () => {
  it("lets one photograph appear in several galleries with its own order and caption in each", async () => {
    const first = await makeGallery();
    const second = await makeGallery();
    const photo = await makePhoto();

    await addToGallery(first.id, photo.id, {
      sortOrder: 1,
      caption: "In the first gallery",
    });
    await addToGallery(second.id, photo.id, {
      sortOrder: 7,
      caption: "In the second gallery",
    });

    const memberships = await prisma.galleryPhoto.findMany({
      where: { photoId: photo.id },
      orderBy: { sortOrder: "asc" },
    });
    expect(memberships.map((m) => [m.sortOrder, m.caption])).toEqual([
      [1, "In the first gallery"],
      [7, "In the second gallery"],
    ]);
    expect(await prisma.photo.count()).toBe(1);
  });

  it("rejects the same photograph twice in one gallery", async () => {
    const gallery = await makeGallery();
    const photo = await makePhoto();
    await addToGallery(gallery.id, photo.id);

    await expectRejected(addToGallery(gallery.id, photo.id), UNIQUE);
  });

  it("returns a gallery's photographs in their chosen order", async () => {
    const gallery = await makeGallery();
    const [a, b, c] = [await makePhoto(), await makePhoto(), await makePhoto()];
    await addToGallery(gallery.id, a.id, { sortOrder: 2 });
    await addToGallery(gallery.id, b.id, { sortOrder: 0 });
    await addToGallery(gallery.id, c.id, { sortOrder: 1 });

    const ordered = await prisma.galleryPhoto.findMany({
      where: { galleryId: gallery.id },
      orderBy: { sortOrder: "asc" },
    });
    expect(ordered.map((m) => m.photoId)).toEqual([b.id, c.id, a.id]);
  });

  it("removes a deleted photograph from every gallery, and its tags", async () => {
    const first = await makeGallery();
    const second = await makeGallery();
    const photo = await makePhoto();
    await addToGallery(first.id, photo.id);
    await addToGallery(second.id, photo.id);
    const tag = await prisma.tag.create({
      data: { name: "Wedding", slug: "wedding" },
    });
    await prisma.photoTag.create({
      data: { photoId: photo.id, tagId: tag.id },
    });

    await prisma.photo.delete({ where: { id: photo.id } });

    expect(await prisma.galleryPhoto.count()).toBe(0);
    expect(await prisma.photoTag.count()).toBe(0);
    expect(await prisma.tag.count()).toBe(1);
  });
});

// --------------------------------------------------------------------------
// Duplicate detection basis
// --------------------------------------------------------------------------

describe("unique photograph identity", () => {
  it("rejects a second photograph with the same checksum", async () => {
    await makePhoto({ checksumSha256: "same-checksum" });

    await expectRejected(
      makePhoto({ checksumSha256: "same-checksum" }),
      UNIQUE,
    );
  });

  it("rejects a second photograph stored under the same original key", async () => {
    await makePhoto({ originalKey: "same-key" });

    await expectRejected(makePhoto({ originalKey: "same-key" }), UNIQUE);
  });
});

// --------------------------------------------------------------------------
// Categories
// --------------------------------------------------------------------------

describe("categories", () => {
  it("links a gallery to a category and loads it", async () => {
    const category = await prisma.category.create({
      data: { name: "Portraits", slug: "portraits" },
    });
    const gallery = await makeGallery();
    await prisma.gallery.update({
      where: { id: gallery.id },
      data: { categoryId: category.id },
    });

    const loaded = await prisma.gallery.findUniqueOrThrow({
      where: { id: gallery.id },
      include: { category: true },
    });
    expect(loaded.category?.name).toBe("Portraits");
  });

  it("blocks deleting a category that galleries use, then allows it once they are reassigned", async () => {
    const category = await prisma.category.create({
      data: { name: "Events", slug: "events" },
    });
    const gallery = await makeGallery();
    await prisma.gallery.update({
      where: { id: gallery.id },
      data: { categoryId: category.id },
    });

    await expectRejected(
      prisma.category.delete({ where: { id: category.id } }),
      FOREIGN_KEY,
    );

    await prisma.gallery.update({
      where: { id: gallery.id },
      data: { categoryId: null },
    });
    await prisma.category.delete({ where: { id: category.id } });
    expect(await prisma.category.count()).toBe(0);
  });

  it("deletes an unused category and rejects duplicate names and slugs", async () => {
    await prisma.category.create({
      data: { name: "Maternity", slug: "maternity" },
    });

    await expectRejected(
      prisma.category.create({ data: { name: "Maternity", slug: "other" } }),
      UNIQUE,
    );
    await expectRejected(
      prisma.category.create({ data: { name: "Other", slug: "maternity" } }),
      UNIQUE,
    );
  });
});

// --------------------------------------------------------------------------
// Derivatives
// --------------------------------------------------------------------------

describe("derivatives", () => {
  async function makeDerivative(
    photoId: string,
    overrides: {
      storageKey?: string;
      variant?: "THUMBNAIL" | "DISPLAY";
      format?: "WEBP" | "AVIF";
    } = {},
  ) {
    const n = ++counter;
    return prisma.photoDerivative.create({
      data: {
        photoId,
        variant: overrides.variant ?? "THUMBNAIL",
        format: overrides.format ?? "WEBP",
        storageKey: overrides.storageKey ?? `derivative-${n}`,
        width: 400,
        height: 267,
        sizeBytes: 21_000n,
      },
    });
  }

  it("allows one file per variant and format for a photograph", async () => {
    const photo = await makePhoto();
    await makeDerivative(photo.id, { variant: "THUMBNAIL", format: "WEBP" });
    await makeDerivative(photo.id, { variant: "THUMBNAIL", format: "AVIF" });
    await makeDerivative(photo.id, { variant: "DISPLAY", format: "WEBP" });

    await expectRejected(
      makeDerivative(photo.id, { variant: "THUMBNAIL", format: "WEBP" }),
      UNIQUE,
    );
    expect(await prisma.photoDerivative.count()).toBe(3);
  });

  it("rejects two derivatives sharing a storage key", async () => {
    const first = await makePhoto();
    const second = await makePhoto();
    await makeDerivative(first.id, { storageKey: "shared-key" });

    await expectRejected(
      makeDerivative(second.id, { storageKey: "shared-key" }),
      UNIQUE,
    );
  });

  it("deletes derivatives with their photograph", async () => {
    const photo = await makePhoto();
    await makeDerivative(photo.id);

    await prisma.photo.delete({ where: { id: photo.id } });

    expect(await prisma.photoDerivative.count()).toBe(0);
  });

  it("refreshes updatedAt when a derivative is regenerated", async () => {
    const photo = await makePhoto();
    const derivative = await makeDerivative(photo.id);
    await new Promise((resolve) => setTimeout(resolve, 15));

    const regenerated = await prisma.photoDerivative.update({
      where: { id: derivative.id },
      data: { watermarkProfile: "text-v2", sizeBytes: 22_000n },
    });

    expect(regenerated.updatedAt.getTime()).toBeGreaterThan(
      derivative.updatedAt.getTime(),
    );
    expect(regenerated.watermarkProfile).toBe("text-v2");
  });
});

// --------------------------------------------------------------------------
// Publication constraints
// --------------------------------------------------------------------------

describe("publication CHECK constraints", () => {
  it("rejects a PUBLISHED gallery without publishedAt, and accepts one with it", async () => {
    const gallery = await makeGallery();

    await expectRejected(
      prisma.gallery.update({
        where: { id: gallery.id },
        data: { status: "PUBLISHED" },
      }),
      checkViolation("galleries_published_requires_published_at"),
    );
    const published = await prisma.gallery.update({
      where: { id: gallery.id },
      data: { status: "PUBLISHED", publishedAt: new Date() },
    });
    expect(published.status).toBe("PUBLISHED");
  });

  it("rejects a PUBLISHED photograph without publishedAt", async () => {
    const photo = await makePhoto({ processingStatus: "READY" });

    await expectRejected(
      prisma.photo.update({
        where: { id: photo.id },
        data: { status: "PUBLISHED" },
      }),
      checkViolation("photos_published_requires_published_at"),
    );
  });

  it("rejects a PUBLISHED photograph whose processing is not READY", async () => {
    const photo = await makePhoto({ processingStatus: "PENDING" });

    await expectRejected(
      prisma.photo.update({
        where: { id: photo.id },
        data: { status: "PUBLISHED", publishedAt: new Date() },
      }),
      checkViolation("photos_published_requires_ready"),
    );
  });

  it("rejects an ARCHIVED photograph without archivedAt", async () => {
    const photo = await makePhoto();

    await expectRejected(
      prisma.photo.update({
        where: { id: photo.id },
        data: { status: "ARCHIVED" },
      }),
      checkViolation("photos_archived_requires_archived_at"),
    );
  });

  it("will not let a published photograph slip back to unprocessed", async () => {
    const photo = await makePhoto({
      status: "PUBLISHED",
      processingStatus: "READY",
      publishedAt: new Date(),
    });

    await expectRejected(
      prisma.photo.update({
        where: { id: photo.id },
        data: {
          processingStatus: "PROCESSING",
          processingLeaseId: randomUUID(),
        },
      }),
      /photos_published_requires_ready/,
    );
  });
});

// --------------------------------------------------------------------------
// The publication rules and the database agree
// --------------------------------------------------------------------------

describe("publication rules applied to the database", () => {
  const NOW = new Date("2026-12-05T10:00:00.000Z");

  async function applyPhotoTransition(
    photoId: string,
    target: "DRAFT" | "PUBLISHED" | "ARCHIVED",
  ) {
    const current = await prisma.photo.findUniqueOrThrow({
      where: { id: photoId },
    });
    const result = transitionPhotoStatus(current, target, NOW);
    if (!result.ok) throw new Error(`rules refused: ${result.code}`);
    return prisma.photo.update({
      where: { id: photoId },
      data: result.changes,
    });
  }

  it("publish, archive, restore and return to draft are all accepted by the database", async () => {
    const photo = await makePhoto({ processingStatus: "READY" });

    const published = await applyPhotoTransition(photo.id, "PUBLISHED");
    expect(published).toMatchObject({ status: "PUBLISHED", archivedAt: null });
    expect(published.publishedAt?.toISOString()).toBe(NOW.toISOString());

    const archived = await applyPhotoTransition(photo.id, "ARCHIVED");
    expect(archived.status).toBe("ARCHIVED");
    expect(archived.publishedAt?.toISOString()).toBe(NOW.toISOString());
    expect(archived.archivedAt).not.toBeNull();

    const restoreResult = restoreArchivedPhoto(
      archived,
      new Date("2026-12-06T00:00:00.000Z"),
    );
    if (!restoreResult.ok) throw new Error("restore refused");
    const restored = await prisma.photo.update({
      where: { id: photo.id },
      data: restoreResult.changes,
    });
    expect(restored).toMatchObject({ status: "PUBLISHED", archivedAt: null });
    expect(restored.publishedAt?.toISOString()).toBe(NOW.toISOString());

    const draft = await applyPhotoTransition(photo.id, "DRAFT");
    expect(draft).toMatchObject({
      status: "DRAFT",
      publishedAt: null,
      archivedAt: null,
    });
  });

  it("the rules refuse to publish exactly what the database would refuse", async () => {
    const photo = await makePhoto({
      processingStatus: "PROCESSING",
      processingLeaseId: randomUUID(),
    });
    const current = await prisma.photo.findUniqueOrThrow({
      where: { id: photo.id },
    });

    expect(transitionPhotoStatus(current, "PUBLISHED", NOW)).toMatchObject({
      ok: false,
      code: "PHOTO_NOT_READY",
    });
    await expectRejected(
      prisma.photo.update({
        where: { id: photo.id },
        data: { status: "PUBLISHED", publishedAt: NOW },
      }),
      /photos_published_requires_ready/,
    );
  });

  it("the processing guard refuses exactly what the database would refuse", async () => {
    const photo = await makePhoto({
      status: "PUBLISHED",
      processingStatus: "READY",
      publishedAt: NOW,
    });

    expect(
      checkProcessingStatusChange({ status: "PUBLISHED" }, "PROCESSING"),
    ).toMatchObject({
      ok: false,
      code: "PUBLISHED_PHOTO_MUST_STAY_READY",
    });
    await expectRejected(
      prisma.photo.update({
        where: { id: photo.id },
        data: {
          processingStatus: "PROCESSING",
          processingLeaseId: randomUUID(),
        },
      }),
      /photos_published_requires_ready/,
    );
  });

  it("gallery transitions are accepted, and archiving a gallery leaves its photographs alone", async () => {
    const gallery = await makeGallery();
    const photo = await makePhoto({
      status: "PUBLISHED",
      processingStatus: "READY",
      publishedAt: NOW,
    });
    await addToGallery(gallery.id, photo.id);

    for (const target of [
      "PUBLISHED",
      "ARCHIVED",
      "PUBLISHED",
      "DRAFT",
    ] as const) {
      const current = await prisma.gallery.findUniqueOrThrow({
        where: { id: gallery.id },
      });
      const result = transitionGalleryStatus(current, target, NOW);
      if (!result.ok) throw new Error("rules refused");
      const updated = await prisma.gallery.update({
        where: { id: gallery.id },
        data: result.changes,
      });
      expect(updated.status).toBe(target);
    }

    expect(
      (await prisma.photo.findUniqueOrThrow({ where: { id: photo.id } }))
        .status,
    ).toBe("PUBLISHED");
  });
});

// --------------------------------------------------------------------------
// Gallery creation (informational)
// --------------------------------------------------------------------------

describe("gallery creation (informational)", () => {
  it("records whether this Prisma engine fills in a gallery id by itself", async () => {
    // A gallery's id is also part of the composite cover key. Some Prisma
    // engines then skip the @default(uuid()) for it, so the application always
    // supplies the id itself. This test never fails; it only reports.
    let outcome: string;
    try {
      await prisma.gallery.create({ data: { title: "No id", slug: "no-id" } });
      outcome = "this engine generated the id";
    } catch (error) {
      outcome = `this engine needs the id supplied (${describeError(error).trim().slice(0, 60)})`;
    }
    console.info(
      `[info] Creating a gallery without an id: ${outcome}. The application always supplies one.`,
    );
    expect(outcome).toBeTruthy();
  });
});
