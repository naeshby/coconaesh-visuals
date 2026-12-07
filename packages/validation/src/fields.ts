import { z } from "zod";

/**
 * Maximum lengths for text fields, in characters. One place, so the admin
 * forms, the importer and the API all enforce the same limits.
 */
export const TEXT_LIMITS = {
  title: 150,
  description: 1000,
  editorialIntro: 5000,
  location: 150,
  caption: 500,
  altText: 300,
  categoryName: 80,
  categoryDescription: 500,
} as const;

export const MAX_SORT_ORDER = 1_000_000;

// Anything that looks like an HTML tag, comment or processing instruction.
const TAG_LIKE = /<\/?[A-Za-z!?][^>]*>/;
// Control characters. Single-line text allows none; multi-line text allows tab, newline and carriage return.
const CONTROL_SINGLE_LINE = /[\u0000-\u001f\u007f]/;
const CONTROL_MULTI_LINE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

/** Plain text on one line (titles, captions, locations). No HTML, no control characters. */
export function singleLineText(max: number) {
  return z
    .string()
    .trim()
    .min(1, "must not be empty")
    .max(max, `must be at most ${max} characters`)
    .refine((value) => !CONTROL_SINGLE_LINE.test(value), {
      message: "must be a single line without control characters",
    })
    .refine((value) => !TAG_LIKE.test(value), {
      message: "must be plain text without HTML",
    });
}

/** Plain text that may span paragraphs (descriptions, introductions). No HTML. Line breaks become "\n". */
export function multiLineText(max: number) {
  return z
    .string()
    .trim()
    .min(1, "must not be empty")
    .max(max, `must be at most ${max} characters`)
    .refine((value) => !CONTROL_MULTI_LINE.test(value), {
      message: "must not contain control characters",
    })
    .refine((value) => !TAG_LIKE.test(value), {
      message: "must be plain text without HTML",
    })
    .transform((value) => value.replace(/\r\n?/g, "\n"));
}

/** An empty or blank string means "clear this field". */
function blankToNull(value: unknown): unknown {
  return typeof value === "string" && value.trim() === "" ? null : value;
}

export function nullableSingleLineText(max: number) {
  return z.preprocess(blankToNull, singleLineText(max).nullable());
}

export function nullableMultiLineText(max: number) {
  return z.preprocess(blankToNull, multiLineText(max).nullable());
}

/** A calendar date as "YYYY-MM-DD", with no time and no time zone. Real dates only (no 2026-02-30). */
export const dateOnlySchema = z.iso.date();

export const nullableDateOnlySchema = z.preprocess(
  blankToNull,
  dateOnlySchema.nullable(),
);

export const sortOrderSchema = z.number().int().min(0).max(MAX_SORT_ORDER);

/** Rejects an update that changes nothing. */
export function atLeastOneField(value: object): boolean {
  return Object.values(value).some((entry) => entry !== undefined);
}