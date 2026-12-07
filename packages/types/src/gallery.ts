/**
 * Values of the gallery and photo enumerations.
 *
 * These mirror the enums in prisma/schema.prisma. The generated Prisma client
 * exists only in the API, so the shared packages keep their own copy. A test
 * in the API (prisma-enums.test.ts) fails if the two ever drift apart.
 */

export const GALLERY_VISIBILITIES = ["PUBLIC", "UNLISTED", "PRIVATE"] as const;
export type GalleryVisibility = (typeof GALLERY_VISIBILITIES)[number];

export const GALLERY_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export type GalleryStatus = (typeof GALLERY_STATUSES)[number];

export const PHOTO_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export type PhotoStatus = (typeof PHOTO_STATUSES)[number];

export const PHOTO_PROCESSING_STATUSES = [
  "PENDING",
  "PROCESSING",
  "READY",
  "FAILED",
] as const;
export type PhotoProcessingStatus = (typeof PHOTO_PROCESSING_STATUSES)[number];

export const PHOTO_DERIVATIVE_VARIANTS = [
  "THUMBNAIL",
  "DISPLAY",
  "LARGE",
  "WATERMARKED_THUMBNAIL",
  "WATERMARKED_DISPLAY",
  "WATERMARKED_LARGE",
] as const;
export type PhotoDerivativeVariant = (typeof PHOTO_DERIVATIVE_VARIANTS)[number];

export const PHOTO_DERIVATIVE_FORMATS = ["AVIF", "WEBP", "JPEG"] as const;
export type PhotoDerivativeFormat = (typeof PHOTO_DERIVATIVE_FORMATS)[number];