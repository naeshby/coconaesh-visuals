import { PHOTO_STATUSES } from "@coconaesh/types";
import { z } from "zod";
import {
  TEXT_LIMITS,
  atLeastOneField,
  nullableDateOnlySchema,
  nullableSingleLineText,
} from "./fields.js";

export const photoStatusSchema = z.enum(PHOTO_STATUSES);

/**
 * Editing a photograph's descriptive details. File information, dimensions,
 * checksums and processing state are never editable here, and `status` goes
 * through the publication rules. Unknown fields are rejected.
 */
export const updatePhotoSchema = z
  .strictObject({
    altText: nullableSingleLineText(TEXT_LIMITS.altText).optional(),
    caption: nullableSingleLineText(TEXT_LIMITS.caption).optional(),
    capturedOn: nullableDateOnlySchema.optional(),
    isFeatured: z.boolean().optional(),
  })
  .refine(atLeastOneField, { message: "at least one field is required" });
export type UpdatePhotoInput = z.infer<typeof updatePhotoSchema>;

export const changePhotoStatusSchema = z.strictObject({
  status: photoStatusSchema,
});