/**
 * Pure rules for turning the text of an EXIF date into a calendar date.
 * No I/O, no binary parsing, no time zone conversion of the photograph's date.
 * The only time zone used is Asia/Kolkata, and only to work out "tomorrow".
 */

/** The earliest capture date accepted, inclusive. */
export const EARLIEST_CAPTURE_DATE = "1990-01-01";

/** India has no daylight saving time, so a fixed +05:30 offset is exact. */
const KOLKATA_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const EXIF_DATE_TIME = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/;
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInMonth(year: number, month: number): number {
  if (month === 2 && isLeapYear(year)) return 29;
  return DAYS_IN_MONTH[month - 1] ?? 0;
}

/** The calendar date (YYYY-MM-DD) in Asia/Kolkata at the given instant. Throws RangeError for an invalid clock. */
export function kolkataDate(instant: Date): string {
  const ms = instant.getTime();
  if (!Number.isFinite(ms)) throw new RangeError("The clock returned an invalid date.");
  return new Date(ms + KOLKATA_OFFSET_MS).toISOString().slice(0, 10);
}

/** Tomorrow's calendar date (YYYY-MM-DD) in Asia/Kolkata. */
export function tomorrowInKolkata(now: Date): string {
  const ms = now.getTime();
  if (!Number.isFinite(ms)) throw new RangeError("The clock returned an invalid date.");
  return kolkataDate(new Date(ms + DAY_MS));
}

/**
 * Parses the exact EXIF form "YYYY:MM:DD HH:MM:SS". Returns the calendar date
 * as "YYYY-MM-DD", or null when the text is malformed, the date does not exist
 * or the time is out of range. The time is validated and then discarded.
 */
export function parseExifDateTime(text: string): string | null {
  const match = EXIF_DATE_TIME.exec(text);
  if (!match) return null;

  const [, y, mo, d, h, mi, s] = match;
  if (y === undefined || mo === undefined || d === undefined) return null;
  if (h === undefined || mi === undefined || s === undefined) return null;

  const year = Number(y);
  const month = Number(mo);
  const day = Number(d);
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  if (Number(h) > 23 || Number(mi) > 59 || Number(s) > 59) return null;

  return `${y}-${mo}-${d}`;
}

/** True when the date lies between 1990-01-01 and the given "tomorrow", inclusive. */
export function isPlausibleCaptureDate(date: string, tomorrow: string): boolean {
  return date >= EARLIEST_CAPTURE_DATE && date <= tomorrow;
}

/**
 * DateTimeOriginal first, DateTimeDigitized as the fallback. Each candidate is
 * parsed and range-checked independently, so an unusable Original falls
 * through to the Digitized value. Returns null when neither is usable.
 */
export function pickCaptureDate(
  original: string | null,
  digitized: string | null,
  now: Date,
): string | null {
  const tomorrow = tomorrowInKolkata(now);
  for (const candidate of [original, digitized]) {
    if (candidate === null) continue;
    const date = parseExifDateTime(candidate);
    if (date !== null && isPlausibleCaptureDate(date, tomorrow)) return date;
  }
  return null;
}