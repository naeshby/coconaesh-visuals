import { describe, expect, it } from "vitest";
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  paginationQuerySchema,
  slugSchema,
  uuidSchema,
} from "./common.js";

describe("uuidSchema", () => {
  it("accepts a valid UUID", () => {
    expect(
      uuidSchema.safeParse("3f2b8c1e-5d4a-4e7b-9a6c-1d2e3f4a5b6c").success,
    ).toBe(true);
  });

  it("rejects text that is not a UUID", () => {
    expect(uuidSchema.safeParse("not-a-uuid").success).toBe(false);
    expect(uuidSchema.safeParse("").success).toBe(false);
  });
});

describe("slugSchema", () => {
  it.each(["wedding", "golden-hour-2026", "a1-b2-c3"])("accepts %s", (slug) => {
    expect(slugSchema.safeParse(slug).success).toBe(true);
  });

  it.each([
    "",
    "Upper-Case",
    "has space",
    "double--hyphen",
    "-leading",
    "trailing-",
    "under_score",
    "../escape",
  ])("rejects %j", (slug) => {
    expect(slugSchema.safeParse(slug).success).toBe(false);
  });

  it("rejects slugs longer than 120 characters", () => {
    expect(slugSchema.safeParse("a".repeat(121)).success).toBe(false);
    expect(slugSchema.safeParse("a".repeat(120)).success).toBe(true);
  });
});

describe("paginationQuerySchema", () => {
  it("applies defaults when nothing is supplied", () => {
    expect(paginationQuerySchema.parse({})).toEqual({
      page: 1,
      pageSize: DEFAULT_PAGE_SIZE,
    });
  });

  it("coerces numeric strings from a query string", () => {
    expect(paginationQuerySchema.parse({ page: "3", pageSize: "48" })).toEqual({
      page: 3,
      pageSize: 48,
    });
  });

  it("rejects a page below 1", () => {
    expect(paginationQuerySchema.safeParse({ page: "0" }).success).toBe(false);
  });

  it("rejects a page size above the maximum", () => {
    expect(
      paginationQuerySchema.safeParse({ pageSize: String(MAX_PAGE_SIZE + 1) })
        .success,
    ).toBe(false);
  });

  it("rejects non-integer and non-numeric values", () => {
    expect(paginationQuerySchema.safeParse({ page: "1.5" }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ page: "abc" }).success).toBe(false);
  });
});