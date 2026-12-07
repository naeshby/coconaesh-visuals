import { describe, expect, it } from "vitest";
import { createCategorySchema, updateCategorySchema } from "./category.js";

describe("createCategorySchema", () => {
  it("accepts a name and slug, with optional description and order", () => {
    expect(createCategorySchema.parse({ name: " Portraits ", slug: "portraits" })).toEqual({
      name: "Portraits",
      slug: "portraits",
    });
    expect(
      createCategorySchema.safeParse({
        name: "Creative and model",
        slug: "creative-and-model",
        description: "Editorial and creative work.",
        sortOrder: 5,
      }).success,
    ).toBe(true);
  });

  it("requires both name and slug and enforces the limits", () => {
    expect(createCategorySchema.safeParse({ name: "Portraits" }).success).toBe(false);
    expect(createCategorySchema.safeParse({ slug: "portraits" }).success).toBe(false);
    expect(createCategorySchema.safeParse({ name: "a".repeat(81), slug: "x" }).success).toBe(false);
    expect(
      createCategorySchema.safeParse({ name: "N", slug: "n", description: "a".repeat(501) }).success,
    ).toBe(false);
  });

  it("rejects unknown fields", () => {
    expect(createCategorySchema.safeParse({ name: "N", slug: "n", galleries: [] }).success).toBe(false);
  });
});

describe("updateCategorySchema", () => {
  it("accepts a partial update and clears the description with blank or null", () => {
    expect(updateCategorySchema.parse({ description: "" })).toEqual({ description: null });
    expect(updateCategorySchema.safeParse({ sortOrder: 2 }).success).toBe(true);
  });

  it("requires at least one field and rejects a blank name", () => {
    expect(updateCategorySchema.safeParse({}).success).toBe(false);
    expect(updateCategorySchema.safeParse({ name: " " }).success).toBe(false);
  });
});