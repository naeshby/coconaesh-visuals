import { GALLERY_STATUSES, GALLERY_VISIBILITIES } from "@coconaesh/types";
import { describe, expect, it } from "vitest";
import {
  addGalleryPhotoSchema,
  changeGalleryStatusSchema,
  createGallerySchema,
  galleryStatusSchema,
  galleryVisibilitySchema,
  setGalleryCoverSchema,
  updateGallerySchema,
} from "./gallery.js";

const UUID = "3f2b8c1e-5d4a-4e7b-9a6c-1d2e3f4a5b6c";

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

describe("createGallerySchema", () => {
  it("accepts a minimal gallery", () => {
    const result = createGallerySchema.parse({ title: " Golden Hour ", slug: "golden-hour" });
    expect(result).toEqual({ title: "Golden Hour", slug: "golden-hour" });
  });

  it("accepts a complete gallery", () => {
    const result = createGallerySchema.parse({
      title: "Ruth and Sam",
      slug: "ruth-and-sam",
      description: "A wedding in the hills.",
      editorialIntro: "First paragraph.\r\n\r\nSecond paragraph.",
      shootDate: "2026-11-20",
      location: "Shimla, Himachal Pradesh",
      categoryId: UUID,
      isFeatured: true,
      sortOrder: 10,
      visibility: "UNLISTED",
    });
    expect(result.editorialIntro).toBe("First paragraph.\n\nSecond paragraph.");
    expect(result.shootDate).toBe("2026-11-20");
  });

  it("requires a title and a valid slug", () => {
    expect(createGallerySchema.safeParse({ slug: "x" }).success).toBe(false);
    expect(createGallerySchema.safeParse({ title: "X" }).success).toBe(false);
    expect(createGallerySchema.safeParse({ title: "X", slug: "Not A Slug" }).success).toBe(false);
  });

  it("enforces the approved length limits", () => {
    const base = { slug: "x" };
    expect(createGallerySchema.safeParse({ ...base, title: "a".repeat(150) }).success).toBe(true);
    expect(createGallerySchema.safeParse({ ...base, title: "a".repeat(151) }).success).toBe(false);
    expect(
      createGallerySchema.safeParse({ ...base, title: "T", editorialIntro: "a".repeat(5000) }).success,
    ).toBe(true);
    expect(
      createGallerySchema.safeParse({ ...base, title: "T", editorialIntro: "a".repeat(5001) }).success,
    ).toBe(false);
  });

  it("rejects HTML in the editorial introduction", () => {
    expect(
      createGallerySchema.safeParse({ title: "T", slug: "t", editorialIntro: "<script>x</script>" })
        .success,
    ).toBe(false);
  });

  it("cannot set status, publishedAt or the cover, or any unknown field", () => {
    const base = { title: "T", slug: "t" };
    expect(createGallerySchema.safeParse({ ...base, status: "PUBLISHED" }).success).toBe(false);
    expect(createGallerySchema.safeParse({ ...base, publishedAt: "2026-01-01" }).success).toBe(false);
    expect(createGallerySchema.safeParse({ ...base, coverPhotoId: UUID }).success).toBe(false);
    expect(createGallerySchema.safeParse({ ...base, whatever: 1 }).success).toBe(false);
  });

  it("rejects an invalid date, category and visibility", () => {
    const base = { title: "T", slug: "t" };
    expect(createGallerySchema.safeParse({ ...base, shootDate: "2026-02-30" }).success).toBe(false);
    expect(createGallerySchema.safeParse({ ...base, categoryId: "nope" }).success).toBe(false);
    expect(createGallerySchema.safeParse({ ...base, visibility: "SECRET" }).success).toBe(false);
  });
});

describe("updateGallerySchema", () => {
  it("accepts a partial update", () => {
    expect(updateGallerySchema.parse({ isFeatured: false })).toEqual({ isFeatured: false });
  });

  it("clears optional fields with null or a blank string", () => {
    const result = updateGallerySchema.parse({
      description: "",
      editorialIntro: null,
      shootDate: "",
      location: "   ",
      categoryId: null,
    });
    expect(result).toEqual({
      description: null,
      editorialIntro: null,
      shootDate: null,
      location: null,
      categoryId: null,
    });
  });

  it("does not allow a blank title", () => {
    expect(updateGallerySchema.safeParse({ title: "  " }).success).toBe(false);
  });

  it("requires at least one field", () => {
    expect(updateGallerySchema.safeParse({}).success).toBe(false);
  });

  it("cannot change status or cover, or carry unknown fields", () => {
    expect(updateGallerySchema.safeParse({ status: "PUBLISHED" }).success).toBe(false);
    expect(updateGallerySchema.safeParse({ coverPhotoId: UUID }).success).toBe(false);
    expect(updateGallerySchema.safeParse({ title: "T", extra: true }).success).toBe(false);
  });
});

describe("changeGalleryStatusSchema", () => {
  it("accepts only a gallery status and nothing else", () => {
    expect(changeGalleryStatusSchema.safeParse({ status: "ARCHIVED" }).success).toBe(true);
    expect(changeGalleryStatusSchema.safeParse({ status: "NOPE" }).success).toBe(false);
    expect(changeGalleryStatusSchema.safeParse({ status: "DRAFT", publishedAt: "x" }).success).toBe(false);
    expect(changeGalleryStatusSchema.safeParse({}).success).toBe(false);
  });
});

describe("setGalleryCoverSchema", () => {
  it("accepts a photograph id or null to clear the cover", () => {
    expect(setGalleryCoverSchema.safeParse({ photoId: UUID }).success).toBe(true);
    expect(setGalleryCoverSchema.safeParse({ photoId: null }).success).toBe(true);
  });

  it("rejects a missing, malformed or extra value", () => {
    expect(setGalleryCoverSchema.safeParse({}).success).toBe(false);
    expect(setGalleryCoverSchema.safeParse({ photoId: "nope" }).success).toBe(false);
    expect(setGalleryCoverSchema.safeParse({ photoId: UUID, galleryId: UUID }).success).toBe(false);
  });
});

describe("addGalleryPhotoSchema", () => {
  it("accepts a photograph with an optional position and caption", () => {
    expect(addGalleryPhotoSchema.safeParse({ photoId: UUID }).success).toBe(true);
    expect(
      addGalleryPhotoSchema.safeParse({ photoId: UUID, sortOrder: 3, caption: "The first dance" })
        .success,
    ).toBe(true);
  });

  it("limits captions to 500 characters and rejects bad input", () => {
    expect(addGalleryPhotoSchema.safeParse({ photoId: UUID, caption: "a".repeat(500) }).success).toBe(true);
    expect(addGalleryPhotoSchema.safeParse({ photoId: UUID, caption: "a".repeat(501) }).success).toBe(false);
    expect(addGalleryPhotoSchema.safeParse({ sortOrder: 1 }).success).toBe(false);
    expect(addGalleryPhotoSchema.safeParse({ photoId: UUID, sortOrder: -1 }).success).toBe(false);
  });
});