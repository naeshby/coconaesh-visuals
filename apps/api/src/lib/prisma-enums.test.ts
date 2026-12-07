import {
  GALLERY_STATUSES,
  GALLERY_VISIBILITIES,
  PHOTO_DERIVATIVE_FORMATS,
  PHOTO_DERIVATIVE_VARIANTS,
  PHOTO_PROCESSING_STATUSES,
  PHOTO_STATUSES,
} from "@coconaesh/types";
import { describe, expect, it } from "vitest";
import {
  GalleryStatus,
  GalleryVisibility,
  PhotoDerivativeFormat,
  PhotoDerivativeVariant,
  PhotoProcessingStatus,
  PhotoStatus,
} from "../generated/prisma/enums.js";

/**
 * packages/types keeps its own copy of the enum values, because the generated
 * Prisma client exists only in the API. If prisma/schema.prisma changes and
 * the shared copy is not updated (or the other way round), one of these
 * tests fails.
 */
function sorted(values: readonly string[]): string[] {
  return [...values].sort();
}

describe("shared enum constants match the Prisma schema", () => {
  it.each([
    ["GalleryVisibility", GalleryVisibility, GALLERY_VISIBILITIES],
    ["GalleryStatus", GalleryStatus, GALLERY_STATUSES],
    ["PhotoStatus", PhotoStatus, PHOTO_STATUSES],
    ["PhotoProcessingStatus", PhotoProcessingStatus, PHOTO_PROCESSING_STATUSES],
    ["PhotoDerivativeVariant", PhotoDerivativeVariant, PHOTO_DERIVATIVE_VARIANTS],
    ["PhotoDerivativeFormat", PhotoDerivativeFormat, PHOTO_DERIVATIVE_FORMATS],
  ] as const)("%s", (_name, prismaEnum, shared) => {
    expect(sorted(Object.values(prismaEnum))).toEqual(sorted(shared));
  });
});