/*
  Warnings:

  - You are about to drop the `system_checks` table. If the table is not empty, all the data it contains will be lost.

*/
-- CreateEnum
CREATE TYPE "GalleryVisibility" AS ENUM ('PUBLIC', 'UNLISTED', 'PRIVATE');

-- CreateEnum
CREATE TYPE "GalleryStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PhotoProcessingStatus" AS ENUM ('PENDING', 'PROCESSING', 'READY', 'FAILED');

-- CreateEnum
CREATE TYPE "PhotoDerivativeVariant" AS ENUM ('THUMBNAIL', 'DISPLAY', 'LARGE', 'WATERMARKED_THUMBNAIL', 'WATERMARKED_DISPLAY', 'WATERMARKED_LARGE');

-- CreateEnum
CREATE TYPE "PhotoDerivativeFormat" AS ENUM ('AVIF', 'WEBP', 'JPEG');

-- DropTable
DROP TABLE "system_checks";

-- CreateTable
CREATE TABLE "galleries" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "visibility" "GalleryVisibility" NOT NULL DEFAULT 'PUBLIC',
    "status" "GalleryStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "galleries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "photos" (
    "id" UUID NOT NULL,
    "originalFilename" TEXT NOT NULL,
    "originalKey" TEXT NOT NULL,
    "originalMimeType" TEXT NOT NULL DEFAULT 'image/jpeg',
    "originalSizeBytes" BIGINT NOT NULL,
    "checksumSha256" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "altText" TEXT,
    "caption" TEXT,
    "processingStatus" "PhotoProcessingStatus" NOT NULL DEFAULT 'PENDING',
    "processingError" TEXT,
    "processedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "photo_derivatives" (
    "id" UUID NOT NULL,
    "photoId" UUID NOT NULL,
    "variant" "PhotoDerivativeVariant" NOT NULL,
    "format" "PhotoDerivativeFormat" NOT NULL,
    "storageKey" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "sizeBytes" BIGINT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "photo_derivatives_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gallery_photos" (
    "id" UUID NOT NULL,
    "galleryId" UUID NOT NULL,
    "photoId" UUID NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "caption" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gallery_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tags" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "photo_tags" (
    "photoId" UUID NOT NULL,
    "tagId" UUID NOT NULL,

    CONSTRAINT "photo_tags_pkey" PRIMARY KEY ("photoId","tagId")
);

-- CreateIndex
CREATE UNIQUE INDEX "galleries_slug_key" ON "galleries"("slug");

-- CreateIndex
CREATE INDEX "galleries_visibility_status_idx" ON "galleries"("visibility", "status");

-- CreateIndex
CREATE INDEX "galleries_publishedAt_idx" ON "galleries"("publishedAt");

-- CreateIndex
CREATE INDEX "galleries_createdAt_idx" ON "galleries"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "photos_originalKey_key" ON "photos"("originalKey");

-- CreateIndex
CREATE UNIQUE INDEX "photos_checksumSha256_key" ON "photos"("checksumSha256");

-- CreateIndex
CREATE INDEX "photos_processingStatus_idx" ON "photos"("processingStatus");

-- CreateIndex
CREATE INDEX "photos_createdAt_idx" ON "photos"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "photo_derivatives_storageKey_key" ON "photo_derivatives"("storageKey");

-- CreateIndex
CREATE INDEX "photo_derivatives_photoId_idx" ON "photo_derivatives"("photoId");

-- CreateIndex
CREATE UNIQUE INDEX "photo_derivatives_photoId_variant_format_key" ON "photo_derivatives"("photoId", "variant", "format");

-- CreateIndex
CREATE INDEX "gallery_photos_galleryId_sortOrder_idx" ON "gallery_photos"("galleryId", "sortOrder");

-- CreateIndex
CREATE INDEX "gallery_photos_photoId_idx" ON "gallery_photos"("photoId");

-- CreateIndex
CREATE UNIQUE INDEX "gallery_photos_galleryId_photoId_key" ON "gallery_photos"("galleryId", "photoId");

-- CreateIndex
CREATE UNIQUE INDEX "tags_name_key" ON "tags"("name");

-- CreateIndex
CREATE UNIQUE INDEX "tags_slug_key" ON "tags"("slug");

-- CreateIndex
CREATE INDEX "photo_tags_tagId_idx" ON "photo_tags"("tagId");

-- AddForeignKey
ALTER TABLE "photo_derivatives" ADD CONSTRAINT "photo_derivatives_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "photos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gallery_photos" ADD CONSTRAINT "gallery_photos_galleryId_fkey" FOREIGN KEY ("galleryId") REFERENCES "galleries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gallery_photos" ADD CONSTRAINT "gallery_photos_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "photos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photo_tags" ADD CONSTRAINT "photo_tags_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "photos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photo_tags" ADD CONSTRAINT "photo_tags_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;
