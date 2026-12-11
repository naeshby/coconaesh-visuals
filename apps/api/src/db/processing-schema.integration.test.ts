import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "../generated/prisma/client.js";
import {
  buildClaimChanges,
  buildFailureChanges,
  buildSuccessChanges,
  classifyProcessingFailure,
  decideClaim,
  decideRegeneration,
  decideRequeue,
  decideSweep,
  resolvePhotoProcessingConfig,
} from "../modules/photo-processing/index.js";
import { connectTestDatabase, resetTestDatabase } from "../test/integration.js";

/**
 * Integration tests for the Phase 2A.5 processing columns, against the TEST
 * database: the lease column, its CHECK constraints, the derivative profile
 * column, and agreement between the pure processing rules and the database.
 *
 * Prepare once:  pnpm db:test:migrate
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
  if (prisma) {
    await resetTestDatabase(prisma);
    await prisma.$disconnect();
  }
});

const config = resolvePhotoProcessingConfig();
const NOW = new Date("2026-12-11T10:00:00.000Z");

type PhotoOverrides = {
  status?: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  processingStatus?: "PENDING" | "PROCESSING" | "READY" | "FAILED";
  processingAttempts?: number;
  processingErrorCode?: string | null;
  processingError?: string | null;
  processingStartedAt?: Date | null;
  processingLeaseId?: string | null;
  publishedAt?: Date | null;
};

async function makePhoto(overrides: PhotoOverrides = {}) {
  return prisma.photo.create({
    data: {
      originalFilename: "photo.jpg",
      originalKey: `key-${randomUUID()}`,
      originalSizeBytes: 1000n,
      checksumSha256: `sha-${randomUUID()}`,
      width: 6000,
      height: 4000,
      ...overrides,
    },
  });
}

/** The database error names the CHECK constraint that refused the write. */
async function expectConstraint(promise: Promise<unknown>, constraint: string) {
  await expect(promise).rejects.toThrow(new RegExp(constraint));
}

const LEASE_CHECK = "photos_processing_lease_matches_status";
const ATTEMPTS_CHECK = "photos_processing_attempts_not_negative";

describe("processing lease", () => {
  it("a new photograph has no lease", async () => {
    const photo = await makePhoto();
    expect(photo.processingLeaseId).toBeNull();
  });

  it("accepts a lease while PROCESSING", async () => {
    const lease = randomUUID();
    const photo = await makePhoto({
      processingStatus: "PROCESSING",
      processingLeaseId: lease,
      processingAttempts: 1,
      processingStartedAt: NOW,
    });
    expect(photo.processingLeaseId).toBe(lease);
  });

  it("rejects PROCESSING without a lease", async () => {
    await expectConstraint(
      makePhoto({ processingStatus: "PROCESSING", processingAttempts: 1, processingStartedAt: NOW }),
      LEASE_CHECK,
    );
  });

  it("rejects a lease on a photograph that is not PROCESSING", async () => {
    for (const processingStatus of ["PENDING", "READY", "FAILED"] as const) {
      await expectConstraint(
        makePhoto({ processingStatus, processingLeaseId: randomUUID() }),
        LEASE_CHECK,
      );
    }
  });

  it("rejects a negative attempt count", async () => {
    await expectConstraint(makePhoto({ processingAttempts: -1 }), ATTEMPTS_CHECK);
  });

  it("fences a write by the lease: the right lease updates, a wrong one matches nothing", async () => {
    const lease = randomUUID();
    const photo = await makePhoto({
      processingStatus: "PROCESSING",
      processingLeaseId: lease,
      processingAttempts: 1,
      processingStartedAt: NOW,
    });

    const wrong = await prisma.photo.updateMany({
      where: { id: photo.id, processingStatus: "PROCESSING", processingLeaseId: randomUUID() },
      data: buildSuccessChanges(NOW),
    });
    expect(wrong.count).toBe(0);
    expect((await prisma.photo.findUniqueOrThrow({ where: { id: photo.id } })).processingStatus).toBe(
      "PROCESSING",
    );

    const right = await prisma.photo.updateMany({
      where: { id: photo.id, processingStatus: "PROCESSING", processingLeaseId: lease },
      data: buildSuccessChanges(NOW),
    });
    expect(right.count).toBe(1);
    const after = await prisma.photo.findUniqueOrThrow({ where: { id: photo.id } });
    expect(after.processingStatus).toBe("READY");
    expect(after.processingLeaseId).toBeNull();
  });
});

describe("derivative processing profile", () => {
  it("stores a profile and allows none", async () => {
    const photo = await makePhoto();
    const profile = `pp1-${"a".repeat(32)}`;
    const base = { photoId: photo.id, variant: "WATERMARKED_THUMBNAIL", width: 480, height: 320, sizeBytes: 1000n } as const;

    await prisma.photoDerivative.create({
      data: { ...base, format: "AVIF", storageKey: `k-${randomUUID()}`, processingProfile: profile },
    });
    await prisma.photoDerivative.create({
      data: { ...base, format: "WEBP", storageKey: `k-${randomUUID()}` },
    });

    const rows = await prisma.photoDerivative.findMany({
      where: { photoId: photo.id },
      orderBy: { format: "asc" },
    });
    expect(rows.map((row) => row.processingProfile)).toEqual([profile, null]);
  });
});

describe("pure processing rules agree with the database", () => {
  it("accepts what a first-attempt claim writes", async () => {
    const photo = await makePhoto();
    const decision = decideClaim(photo, NOW, config);
    if (!decision.ok) throw new Error(decision.message);
    expect(decision).toMatchObject({ kind: "first_attempt", attempt: 1 });

    const lease = randomUUID();
    const claimed = await prisma.photo.update({
      where: { id: photo.id },
      data: buildClaimChanges(decision, NOW, lease),
    });
    expect(claimed).toMatchObject({
      processingStatus: "PROCESSING",
      processingAttempts: 1,
      processingLeaseId: lease,
    });
    expect(claimed.processingStartedAt).toEqual(NOW);
  });

  it("accepts what a success writes", async () => {
    const photo = await makePhoto({
      processingStatus: "PROCESSING",
      processingLeaseId: randomUUID(),
      processingAttempts: 1,
      processingStartedAt: NOW,
    });
    const done = await prisma.photo.update({ where: { id: photo.id }, data: buildSuccessChanges(NOW) });
    expect(done).toMatchObject({
      processingStatus: "READY",
      processingLeaseId: null,
      processingErrorCode: null,
      processingError: null,
    });
    expect(done.processedAt).toEqual(NOW);
  });

  it("accepts what a failure writes", async () => {
    const photo = await makePhoto({
      processingStatus: "PROCESSING",
      processingLeaseId: randomUUID(),
      processingAttempts: 1,
      processingStartedAt: NOW,
    });
    const failure = classifyProcessingFailure(new Error("boom"));
    const failed = await prisma.photo.update({ where: { id: photo.id }, data: buildFailureChanges(failure) });
    expect(failed).toMatchObject({
      processingStatus: "FAILED",
      processingErrorCode: "UNEXPECTED_ERROR",
      processingLeaseId: null,
    });
  });

  it("accepts what a requeue writes", async () => {
    const photo = await makePhoto({
      processingStatus: "FAILED",
      processingAttempts: 3,
      processingErrorCode: "STORAGE_ERROR",
      processingError: "Storage failed while processing the photograph.",
    });
    const decision = decideRequeue(photo);
    if (!decision.ok) throw new Error(decision.message);

    const requeued = await prisma.photo.update({ where: { id: photo.id }, data: decision.changes });
    expect(requeued).toMatchObject({
      processingStatus: "PENDING",
      processingAttempts: 0,
      processingErrorCode: null,
      processingError: null,
      processingStartedAt: null,
      processingLeaseId: null,
    });
  });

  it("accepts what a sweep of exhausted, abandoned work writes", async () => {
    const photo = await makePhoto({
      processingStatus: "PROCESSING",
      processingLeaseId: randomUUID(),
      processingAttempts: config.maxAttempts,
      processingStartedAt: new Date(NOW.getTime() - 11 * 60_000),
    });
    const decision = decideSweep(photo, NOW, config);
    if (!decision.sweep) throw new Error("The rules should sweep this photograph.");

    const swept = await prisma.photo.update({ where: { id: photo.id }, data: decision.changes });
    expect(swept).toMatchObject({
      processingStatus: "FAILED",
      processingErrorCode: "PROCESSING_ABANDONED",
      processingLeaseId: null,
    });
  });

  it("accepts regenerating an unpublished READY photograph and restarts its attempts", async () => {
    const photo = await makePhoto({ processingStatus: "READY", processingAttempts: 2 });
    const decision = decideRegeneration(photo);
    if (!decision.ok) throw new Error(decision.message);

    const lease = randomUUID();
    const claimed = await prisma.photo.update({
      where: { id: photo.id },
      data: buildClaimChanges(decision, NOW, lease),
    });
    expect(claimed).toMatchObject({
      processingStatus: "PROCESSING",
      processingAttempts: 1,
      processingLeaseId: lease,
    });
  });

  it("refuses regenerating a published photograph in the rules and in the database", async () => {
    const photo = await makePhoto({ status: "PUBLISHED", processingStatus: "READY", publishedAt: NOW });
    expect(decideRegeneration(photo)).toMatchObject({ ok: false, reason: "PHOTO_PUBLISHED" });

    await expectConstraint(
      prisma.photo.update({
        where: { id: photo.id },
        data: buildClaimChanges({ attempt: 1 }, NOW, randomUUID()),
      }),
      "photos_published_requires_ready",
    );
  });
});