import { z } from "zod";
import { slugSchema } from "./common.js";
import {
  TEXT_LIMITS,
  atLeastOneField,
  nullableMultiLineText,
  singleLineText,
  sortOrderSchema,
} from "./fields.js";

export const createCategorySchema = z.strictObject({
  name: singleLineText(TEXT_LIMITS.categoryName),
  slug: slugSchema,
  description: nullableMultiLineText(TEXT_LIMITS.categoryDescription).optional(),
  sortOrder: sortOrderSchema.optional(),
});
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

export const updateCategorySchema = z
  .strictObject({
    name: singleLineText(TEXT_LIMITS.categoryName).optional(),
    slug: slugSchema.optional(),
    description: nullableMultiLineText(TEXT_LIMITS.categoryDescription).optional(),
    sortOrder: sortOrderSchema.optional(),
  })
  .refine(atLeastOneField, { message: "at least one field is required" });
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;