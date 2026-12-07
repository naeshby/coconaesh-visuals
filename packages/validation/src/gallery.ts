import { GALLERY_STATUSES, GALLERY_VISIBILITIES } from "@coconaesh/types";
import { z } from "zod";
import { slugSchema, uuidSchema } from "./common.js";
import {
  TEXT_LIMITS,
  atLeastOneField,
  nullableDateOnlySchema,
  nullableMultiLineText,
  nullableSingleLineText,
  singleLineText,
  sortOrderSchema,
} from "./fields.js";

export const galleryVisibilitySchema = z.enum(GALLERY_VISIBILITIES);
export const galleryStatusSchema = z.enum(GALLERY_STATUSES);

const galleryFields = {
  title: singleLineText(TEXT_LIMITS.title),
  slug: slugSchema,
  description: nullableMultiLineText(TEXT_LIMITS.description),
  editorialIntro: nullableMultiLineText(TEXT_LIMITS.editorialIntro),
  shootDate: nullableDateOnlySchema,
  location: nullableSingleLineText(TEXT_LIMITS.location),
  categoryId: uuidSchema.nullable(),
  isFeatured: z.boolean(),
  sortOrder: sortOrderSchema,
  visibility: galleryVisibilitySchema,
};

/**
 * Creating a gallery. `status` and `coverPhotoId` are deliberately absent:
 * a status change goes through the publication rules (so the timestamps stay
 * consistent), and a cover must be a photograph that is already in the gallery.
 * Unknown fields are rejected.
 */
export const createGallerySchema = z.strictObject({
  title: galleryFields.title,
  slug: galleryFields.slug,
  description: galleryFields.description.optional(),
  editorialIntro: galleryFields.editorialIntro.optional(),
  shootDate: galleryFields.shootDate.optional(),
  location: galleryFields.location.optional(),
  categoryId: galleryFields.categoryId.optional(),
  isFeatured: galleryFields.isFeatured.optional(),
  sortOrder: galleryFields.sortOrder.optional(),
  visibility: galleryFields.visibility.optional(),
});
export type CreateGalleryInput = z.infer<typeof createGallerySchema>;

/** Editing a gallery. Every field is optional, a blank or null value clears the optional ones, and at least one field is required. */
export const updateGallerySchema = z
  .strictObject({
    title: galleryFields.title.optional(),
    slug: galleryFields.slug.optional(),
    description: galleryFields.description.optional(),
    editorialIntro: galleryFields.editorialIntro.optional(),
    shootDate: galleryFields.shootDate.optional(),
    location: galleryFields.location.optional(),
    categoryId: galleryFields.categoryId.optional(),
    isFeatured: galleryFields.isFeatured.optional(),
    sortOrder: galleryFields.sortOrder.optional(),
    visibility: galleryFields.visibility.optional(),
  })
  .refine(atLeastOneField, { message: "at least one field is required" });
export type UpdateGalleryInput = z.infer<typeof updateGallerySchema>;

export const changeGalleryStatusSchema = z.strictObject({
  status: galleryStatusSchema,
});

/** Setting or clearing the cover. The photograph must already be in the gallery (the database enforces this too). */
export const setGalleryCoverSchema = z.strictObject({
  photoId: uuidSchema.nullable(),
});

/** Adding a photograph to a gallery, with its position and an optional gallery-specific caption. */
export const addGalleryPhotoSchema = z.strictObject({
  photoId: uuidSchema,
  sortOrder: sortOrderSchema.optional(),
  caption: nullableSingleLineText(TEXT_LIMITS.caption).optional(),
});
export type AddGalleryPhotoInput = z.infer<typeof addGalleryPhotoSchema>;