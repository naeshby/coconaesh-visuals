import { GALLERY_STATUSES, GALLERY_VISIBILITIES } from "@coconaesh/types";
import { describe, expect, it } from "vitest";
import { galleryStatusSchema, galleryVisibilitySchema } from "./gallery.js";

describe("galleryVisibilitySchema", () => {
  it.each(GALLERY_VISIBILITIES)("accepts %s", (value) => {
    expect(galleryVisibilitySchema.safeParse(value).success).toBe(true);
  });

  it("rejects unknown and wrongly cased values", () => {
    expect(galleryVisibilitySchema.safeParse("SECRET").success).toBe(false);
    expect(galleryVisibilitySchema.safeParse("public").success).toBe(false);
  });
});

describe("galleryStatusSchema", () => {
  it.each(GALLERY_STATUSES)("accepts %s", (value) => {
    expect(galleryStatusSchema.safeParse(value).success).toBe(true);
  });

  it("rejects unknown values", () => {
    expect(galleryStatusSchema.safeParse("DELETED").success).toBe(false);
  });
});