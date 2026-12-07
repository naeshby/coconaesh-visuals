import { describe, expect, it } from "vitest";
import {
  atLeastOneField,
  dateOnlySchema,
  multiLineText,
  nullableDateOnlySchema,
  nullableMultiLineText,
  nullableSingleLineText,
  singleLineText,
  sortOrderSchema,
} from "./fields.js";

describe("singleLineText", () => {
  const schema = singleLineText(20);

  it("trims and accepts ordinary text, including punctuation and accents", () => {
    const roomy = singleLineText(40);
    expect(roomy.parse("  Golden hour, Café 2026  ")).toBe("Golden hour, Café 2026");
    expect(roomy.parse("Ruth & Sam: 3 < 5")).toBe("Ruth & Sam: 3 < 5");
  });

  it.each([
    ["an empty string", ""],
    ["only spaces", "   "],
    ["text over the limit", "a".repeat(21)],
    ["a newline", "line one\nline two"],
    ["a tab", "a\tb"],
    ["a null byte", "a\u0000b"],
    ["an HTML tag", "<b>bold</b>"],
    ["a script tag", "<script>alert(1)</script>"],
    ["an HTML comment", "<!-- x -->"],
  ])("rejects %s", (_label, value) => {
    expect(schema.safeParse(value).success).toBe(false);
  });

  it("rejects non-strings", () => {
    expect(schema.safeParse(42).success).toBe(false);
    expect(schema.safeParse(null).success).toBe(false);
  });
});

describe("multiLineText", () => {
  const schema = multiLineText(100);

  it("keeps paragraph breaks and normalises Windows line endings", () => {
    expect(schema.parse("First paragraph.\r\n\r\nSecond paragraph.")).toBe(
      "First paragraph.\n\nSecond paragraph.",
    );
  });

  it("allows tabs but rejects other control characters and HTML", () => {
    expect(schema.safeParse("a\tb").success).toBe(true);
    expect(schema.safeParse("a\u0007b").success).toBe(false);
    expect(schema.safeParse("<p>html</p>").success).toBe(false);
  });

  it("rejects empty text and text over the limit", () => {
    expect(schema.safeParse("   ").success).toBe(false);
    expect(schema.safeParse("a".repeat(101)).success).toBe(false);
  });
});

describe("nullable text", () => {
  it("turns a blank string into null so a field can be cleared", () => {
    expect(nullableSingleLineText(20).parse("")).toBeNull();
    expect(nullableSingleLineText(20).parse("   ")).toBeNull();
    expect(nullableMultiLineText(20).parse("")).toBeNull();
  });

  it("accepts null and valid text, and still rejects bad text", () => {
    expect(nullableSingleLineText(20).parse(null)).toBeNull();
    expect(nullableSingleLineText(20).parse("Mumbai")).toBe("Mumbai");
    expect(nullableSingleLineText(20).safeParse("<b>x</b>").success).toBe(false);
  });
});

describe("dateOnlySchema", () => {
  it("accepts real calendar dates", () => {
    expect(dateOnlySchema.parse("2026-11-28")).toBe("2026-11-28");
    expect(dateOnlySchema.parse("2028-02-29")).toBe("2028-02-29");
  });

  it.each([
    "2026-02-30",
    "2027-02-29",
    "2026-13-01",
    "2026-11-28T10:00:00Z",
    "28/11/2026",
    "2026-1-5",
    "",
  ])("rejects %j", (value) => {
    expect(dateOnlySchema.safeParse(value).success).toBe(false);
  });

  it("nullable form clears on blank or null", () => {
    expect(nullableDateOnlySchema.parse("")).toBeNull();
    expect(nullableDateOnlySchema.parse(null)).toBeNull();
    expect(nullableDateOnlySchema.parse("2026-11-28")).toBe("2026-11-28");
  });
});

describe("sortOrderSchema", () => {
  it("accepts whole numbers in range and rejects the rest", () => {
    expect(sortOrderSchema.safeParse(0).success).toBe(true);
    expect(sortOrderSchema.safeParse(1_000_000).success).toBe(true);
    expect(sortOrderSchema.safeParse(-1).success).toBe(false);
    expect(sortOrderSchema.safeParse(1.5).success).toBe(false);
    expect(sortOrderSchema.safeParse(1_000_001).success).toBe(false);
    expect(sortOrderSchema.safeParse("3").success).toBe(false);
  });
});

describe("atLeastOneField", () => {
  it("is false for an empty object or only undefined values", () => {
    expect(atLeastOneField({})).toBe(false);
    expect(atLeastOneField({ a: undefined })).toBe(false);
  });

  it("is true when anything is set, including null and false", () => {
    expect(atLeastOneField({ a: null })).toBe(true);
    expect(atLeastOneField({ a: false })).toBe(true);
  });
});