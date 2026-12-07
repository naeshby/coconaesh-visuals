import { PHOTO_STATUSES } from "@coconaesh/types";
import { describe, expect, it } from "vitest";
import { changePhotoStatusSchema, photoStatusSchema, updatePhotoSchema } from "./photo.js";

describe("photoStatusSchema", () => {
  it.each(PHOTO_STATUSES)("accepts %s", (value) => {
    expect(photoStatusSchema.safeParse(value).success).toBe(true);
  });

  it("rejects unknown values", () => {
    expect(photoStatusSchema.safeParse("READY").success).toBe(false);
    expect(photoStatusSchema.safeParse("draft").success).toBe(false);
  });
});

describe("updatePhotoSchema", () => {
  it("accepts descriptive details", () => {
    const result = updatePhotoSchema.parse({
      altText: "A bride laughing at sunset",
      caption: "Golden hour",
      capturedOn: "2026-11-20",
      isFeatured: true,
    });
    expect(result.capturedOn).toBe("2026-11-20");
  });

  it("clears details with blank or null", () => {
    expect(updatePhotoSchema.parse({ altText: "", caption: null, capturedOn: "" })).toEqual({
      altText: null,
      caption: null,
      capturedOn: null,
    });
  });

  it("enforces the limits (alt text 300, caption 500)", () => {
    expect(updatePhotoSchema.safeParse({ altText: "a".repeat(300) }).success).toBe(true);
    expect(updatePhotoSchema.safeParse({ altText: "a".repeat(301) }).success).toBe(false);
    expect(updatePhotoSchema.safeParse({ caption: "a".repeat(500) }).success).toBe(true);
    expect(updatePhotoSchema.safeParse({ caption: "a".repeat(501) }).success).toBe(false);
  });

  it("rejects HTML, a bad date and an empty update", () => {
    expect(updatePhotoSchema.safeParse({ caption: "<b>x</b>" }).success).toBe(false);
    expect(updatePhotoSchema.safeParse({ capturedOn: "2026-02-30" }).success).toBe(false);
    expect(updatePhotoSchema.safeParse({}).success).toBe(false);
  });

  it("cannot change status, file details, dimensions, checksum or processing state", () => {
    for (const field of [
      "status",
      "publishedAt",
      "archivedAt",
      "originalKey",
      "originalFilename",
      "width",
      "height",
      "checksumSha256",
      "processingStatus",
      "latitude",
      "gps",
    ]) {
      expect(updatePhotoSchema.safeParse({ caption: "x", [field]: "value" }).success).toBe(false);
    }
  });
});

describe("changePhotoStatusSchema", () => {
  it("accepts only a photo status and nothing else", () => {
    expect(changePhotoStatusSchema.safeParse({ status: "PUBLISHED" }).success).toBe(true);
    expect(changePhotoStatusSchema.safeParse({ status: "NOPE" }).success).toBe(false);
    expect(changePhotoStatusSchema.safeParse({ status: "DRAFT", publishedAt: "x" }).success).toBe(false);
    expect(changePhotoStatusSchema.safeParse({}).success).toBe(false);
  });
});