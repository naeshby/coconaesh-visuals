import type { PhotoDerivativeFormat, PhotoDerivativeVariant } from "@coconaesh/types";

/**
 * Storage keys and content types for generated images.
 *
 * Keys are relative names that satisfy the storage layer's key rules:
 *   derivatives area: <photoId>/<variant>.<extension>   e.g. <uuid>/watermarked-display.avif
 *   originals area:   <photoId>/original.jpg
 *
 * The area is chosen by the caller and is not part of the key.
 */

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const FORMAT_EXTENSION: Record<PhotoDerivativeFormat, string> = {
  AVIF: "avif",
  WEBP: "webp",
  JPEG: "jpg",
};

export const FORMAT_CONTENT_TYPE: Record<PhotoDerivativeFormat, string> = {
  AVIF: "image/avif",
  WEBP: "image/webp",
  JPEG: "image/jpeg",
};

function normalisePhotoId(photoId: string): string {
  if (!UUID_PATTERN.test(photoId)) {
    throw new TypeError("A photograph id must be a UUID.");
  }
  return photoId.toLowerCase();
}

/** WATERMARKED_DISPLAY becomes "watermarked-display". */
export function variantSlug(variant: PhotoDerivativeVariant): string {
  return variant.toLowerCase().replaceAll("_", "-");
}

export function derivativeStorageKey(
  photoId: string,
  variant: PhotoDerivativeVariant,
  format: PhotoDerivativeFormat,
): string {
  return `${normalisePhotoId(photoId)}/${variantSlug(variant)}.${FORMAT_EXTENSION[format]}`;
}

export function originalStorageKey(photoId: string, extension: "jpg"): string {
  return `${normalisePhotoId(photoId)}/original.${extension}`;
}