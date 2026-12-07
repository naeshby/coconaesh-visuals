/*
  Warnings:

  - Added the required column `updatedAt` to the `photo_derivatives` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "PhotoStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- AlterTable
ALTER TABLE "galleries" ADD COLUMN     "categoryId" UUID,
ADD COLUMN     "coverPhotoId" UUID,
ADD COLUMN     "editorialIntro" TEXT,
ADD COLUMN     "isFeatured" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "location" TEXT,
ADD COLUMN     "shootDate" DATE,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "photo_derivatives" ADD COLUMN     "updatedAt" TIMESTAMPTZ(6) NOT NULL,
ADD COLUMN     "watermarkProfile" TEXT;

-- AlterTable
ALTER TABLE "photos" ADD COLUMN     "archivedAt" TIMESTAMPTZ(6),
ADD COLUMN     "capturedOn" DATE,
ADD COLUMN     "isFeatured" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "processingAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "processingErrorCode" TEXT,
ADD COLUMN     "processingStartedAt" TIMESTAMPTZ(6),
ADD COLUMN     "publishedAt" TIMESTAMPTZ(6),
ADD COLUMN     "status" "PhotoStatus" NOT NULL DEFAULT 'DRAFT';

-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "categories_name_key" ON "categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");

-- CreateIndex
CREATE INDEX "categories_sortOrder_idx" ON "categories"("sortOrder");

-- CreateIndex
CREATE INDEX "galleries_categoryId_idx" ON "galleries"("categoryId");

-- CreateIndex
CREATE INDEX "galleries_shootDate_idx" ON "galleries"("shootDate");

-- CreateIndex
CREATE INDEX "galleries_isFeatured_sortOrder_idx" ON "galleries"("isFeatured", "sortOrder");

-- CreateIndex
CREATE INDEX "photos_status_publishedAt_idx" ON "photos"("status", "publishedAt");

-- CreateIndex
CREATE INDEX "photos_isFeatured_status_idx" ON "photos"("isFeatured", "status");

-- CreateIndex
CREATE INDEX "photos_capturedOn_idx" ON "photos"("capturedOn");

-- AddForeignKey
ALTER TABLE "galleries" ADD CONSTRAINT "galleries_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "galleries" ADD CONSTRAINT "galleries_id_coverPhotoId_fkey" FOREIGN KEY ("id", "coverPhotoId") REFERENCES "gallery_photos"("galleryId", "photoId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Added by hand (Prisma does not model CHECK constraints).
-- Publication rules enforced by the database. The service layer enforces the
-- same rules and sets or clears the timestamps consistently.
-- ---------------------------------------------------------------------------

-- A published gallery must record when it was published.
ALTER TABLE "galleries" ADD CONSTRAINT "galleries_published_requires_published_at"
  CHECK ("status" <> 'PUBLISHED' OR "publishedAt" IS NOT NULL);

-- A published photograph must record when it was published.
ALTER TABLE "photos" ADD CONSTRAINT "photos_published_requires_published_at"
  CHECK ("status" <> 'PUBLISHED' OR "publishedAt" IS NOT NULL);

-- A photograph can only be published once its derivatives are ready.
ALTER TABLE "photos" ADD CONSTRAINT "photos_published_requires_ready"
  CHECK ("status" <> 'PUBLISHED' OR "processingStatus" = 'READY');

-- An archived photograph must record when it was archived.
ALTER TABLE "photos" ADD CONSTRAINT "photos_archived_requires_archived_at"
  CHECK ("status" <> 'ARCHIVED' OR "archivedAt" IS NOT NULL);