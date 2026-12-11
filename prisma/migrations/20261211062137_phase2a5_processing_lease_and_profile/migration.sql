-- AlterTable
ALTER TABLE "photo_derivatives" ADD COLUMN     "processingProfile" TEXT;

-- AlterTable
ALTER TABLE "photos" ADD COLUMN     "processingLeaseId" UUID;


-- ---------------------------------------------------------------------------
-- Added by hand (Prisma does not model CHECK constraints).
-- Phase 2A.5: processing lease and attempt rules enforced by the database.
-- ---------------------------------------------------------------------------

-- A photograph holds a processing lease exactly while it is PROCESSING.
ALTER TABLE "photos" ADD CONSTRAINT "photos_processing_lease_matches_status"
  CHECK (("processingStatus" = 'PROCESSING') = ("processingLeaseId" IS NOT NULL));

-- The attempt counter never goes below zero.
ALTER TABLE "photos" ADD CONSTRAINT "photos_processing_attempts_not_negative"
  CHECK ("processingAttempts" >= 0);