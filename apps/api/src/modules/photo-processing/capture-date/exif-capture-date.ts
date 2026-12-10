/**
 * Reads the photograph's capture date from a JPEG's Exif data.
 *
 * This is deliberately not a general EXIF reader. Of everything in the file it
 * ever reads: marker and segment lengths, the TIFF header, the tag numbers of
 * the entries in two tables (to find the entries it wants), the Exif table
 * pointer in the first table, and the two date strings in the Exif table.
 * It never reads the value of any other entry and never visits any other table,
 * so nothing else in the metadata can be returned, logged or stored.
 */
import { pickCaptureDate } from "./capture-date-rules.js";
import { findExifTiffRegion } from "./exif-segment.js";

export interface CaptureDateOptions {
  /** The clock, injected so tests control "tomorrow". */
  readonly now: () => Date;
}

const TAG_EXIF_TABLE_POINTER = 0x8769;
const TAG_DATE_TIME_ORIGINAL = 0x9003;
const TAG_DATE_TIME_DIGITIZED = 0x9004;

const TYPE_ASCII = 2;
const TYPE_LONG = 4;

const HEADER_SIZE = 8;
const ENTRY_SIZE = 12;
const DATE_LENGTH_WITH_TERMINATOR = 20;
const DATE_LENGTH_WITHOUT_TERMINATOR = 19;

interface Tiff {
  readonly bytes: Uint8Array;
  readonly little: boolean;
}

interface Candidates {
  readonly original: string | null;
  readonly digitized: string | null;
}

const NO_CANDIDATES: Candidates = { original: null, digitized: null };

/** The only way bytes are read: null for anything outside the region. */
function byteAt(tiff: Tiff, offset: number): number | null {
  if (!Number.isInteger(offset) || offset < 0 || offset >= tiff.bytes.length) return null;
  return tiff.bytes[offset] ?? null;
}

function u16(tiff: Tiff, offset: number): number | null {
  const a = byteAt(tiff, offset);
  const b = byteAt(tiff, offset + 1);
  if (a === null || b === null) return null;
  return tiff.little ? b * 256 + a : a * 256 + b;
}

function u32(tiff: Tiff, offset: number): number | null {
  const a = byteAt(tiff, offset);
  const b = byteAt(tiff, offset + 1);
  const c = byteAt(tiff, offset + 2);
  const d = byteAt(tiff, offset + 3);
  if (a === null || b === null || c === null || d === null) return null;
  return tiff.little
    ? d * 16777216 + c * 65536 + b * 256 + a
    : a * 16777216 + b * 65536 + c * 256 + d;
}

function openTiff(region: Uint8Array): Tiff | null {
  const first = region[0];
  const second = region[1];
  let little: boolean;
  if (first === 0x49 && second === 0x49) little = true;
  else if (first === 0x4d && second === 0x4d) little = false;
  else return null;

  const tiff: Tiff = { bytes: region, little };
  if (u16(tiff, 2) !== 42) return null;
  return tiff;
}

/**
 * Looks through one table for the wanted tag numbers and returns where each
 * entry starts (the first entry wins). Only the 2-byte tag of each entry is
 * read here. The whole table, including the 4-byte link after it, must fit in
 * the region, so the loop is bounded by the real data size and never by a
 * number the file chose. The link itself is never followed.
 */
function findEntries(
  tiff: Tiff,
  tableOffset: number,
  wanted: readonly number[],
): Map<number, number> | null {
  if (tableOffset < HEADER_SIZE) return null;
  const count = u16(tiff, tableOffset);
  if (count === null) return null;
  const end = tableOffset + 2 + count * ENTRY_SIZE + 4;
  if (end > tiff.bytes.length) return null;

  const found = new Map<number, number>();
  for (let i = 0; i < count; i += 1) {
    const entry = tableOffset + 2 + i * ENTRY_SIZE;
    const tag = u16(tiff, entry);
    if (tag === null) return null;
    if (wanted.includes(tag) && !found.has(tag)) found.set(tag, entry);
  }
  return found;
}

function exifTableOffset(tiff: Tiff): number | null {
  const firstTable = u32(tiff, 4);
  if (firstTable === null) return null;
  const entries = findEntries(tiff, firstTable, [TAG_EXIF_TABLE_POINTER]);
  const entry = entries?.get(TAG_EXIF_TABLE_POINTER);
  if (entry === undefined) return null;
  if (u16(tiff, entry + 2) !== TYPE_LONG) return null;
  if (u32(tiff, entry + 4) !== 1) return null;
  return u32(tiff, entry + 8);
}

function dateText(tiff: Tiff, entry: number | undefined): string | null {
  if (entry === undefined) return null;
  if (u16(tiff, entry + 2) !== TYPE_ASCII) return null;
  const count = u32(tiff, entry + 4);
  if (count !== DATE_LENGTH_WITH_TERMINATOR && count !== DATE_LENGTH_WITHOUT_TERMINATOR) return null;
  const start = u32(tiff, entry + 8);
  if (start === null || start < HEADER_SIZE || start + count > tiff.bytes.length) return null;

  let text = "";
  for (let i = 0; i < count; i += 1) {
    const byte = tiff.bytes[start + i];
    if (byte === undefined || byte > 0x7f) return null;
    if (byte === 0 && i === count - 1 && count === DATE_LENGTH_WITH_TERMINATOR) break;
    text += String.fromCharCode(byte);
  }
  return text;
}

/** Never throws: any failure on file data gives no candidates. */
function readCandidates(bytes: Uint8Array): Candidates {
  try {
    const region = findExifTiffRegion(bytes);
    if (region === null) return NO_CANDIDATES;
    const tiff = openTiff(region);
    if (tiff === null) return NO_CANDIDATES;
    const exifTable = exifTableOffset(tiff);
    if (exifTable === null) return NO_CANDIDATES;
    const entries = findEntries(tiff, exifTable, [TAG_DATE_TIME_ORIGINAL, TAG_DATE_TIME_DIGITIZED]);
    if (entries === null) return NO_CANDIDATES;
    return {
      original: dateText(tiff, entries.get(TAG_DATE_TIME_ORIGINAL)),
      digitized: dateText(tiff, entries.get(TAG_DATE_TIME_DIGITIZED)),
    };
  } catch {
    // A last-resort backstop. It records nothing, so no metadata can reach a log.
    return NO_CANDIDATES;
  }
}

/**
 * The capture date as "YYYY-MM-DD", or null. DateTimeOriginal is used first,
 * DateTimeDigitized second, and each is validated independently. The date is
 * kept as written, with no time zone conversion. Malformed file data gives
 * null; an invalid clock from the caller throws a RangeError.
 */
export function readCaptureDate(bytes: Uint8Array, options: CaptureDateOptions): string | null {
  const { original, digitized } = readCandidates(bytes);
  return pickCaptureDate(original, digitized, options.now());
}