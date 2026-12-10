/**
 * Finds the TIFF region inside a JPEG's Exif segment. It reads only marker
 * bytes, segment lengths and the six-byte Exif identifier. It never interprets
 * the metadata itself, and it never reads beyond a segment's declared end.
 */

const MAX_MARKERS = 1000;
const EXIF_IDENTIFIER = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00] as const;

const MARKER_TEM = 0x01;
const MARKER_RST_FIRST = 0xd0;
const MARKER_RST_LAST = 0xd7;
const MARKER_SOI = 0xd8;
const MARKER_EOI = 0xd9;
const MARKER_SOS = 0xda;
const MARKER_APP1 = 0xe1;

function hasExifIdentifier(bytes: Uint8Array, start: number, end: number): boolean {
  if (end - start < EXIF_IDENTIFIER.length) return false;
  for (let i = 0; i < EXIF_IDENTIFIER.length; i += 1) {
    if (bytes[start + i] !== EXIF_IDENTIFIER[i]) return false;
  }
  return true;
}

/**
 * Returns a view of the bytes that follow the Exif identifier in the first
 * APP1 segment that carries it (the TIFF region), or null when the file is not
 * a JPEG, has no such segment, or is malformed or truncated on the way there.
 * Later Exif segments are never considered.
 */
export function findExifTiffRegion(bytes: Uint8Array): Uint8Array | null {
  const length = bytes.length;
  if (length < 2 || bytes[0] !== 0xff || bytes[1] !== MARKER_SOI) return null;

  let pos = 2;
  for (let examined = 0; examined < MAX_MARKERS; examined += 1) {
    if (pos >= length) return null;
    // A marker must start with FF. Anything else is malformed: never resynchronise.
    if (bytes[pos] !== 0xff) return null;
    // Fill bytes: any number of extra FF before the marker code.
    while (pos < length && bytes[pos] === 0xff) pos += 1;

    const marker = bytes[pos];
    if (marker === undefined || marker === 0x00) return null;
    pos += 1;

    if (marker === MARKER_SOI) return null;
    if (marker === MARKER_EOI || marker === MARKER_SOS) return null;
    if (marker === MARKER_TEM || (marker >= MARKER_RST_FIRST && marker <= MARKER_RST_LAST)) continue;

    if (pos + 2 > length) return null;
    const high = bytes[pos];
    const low = bytes[pos + 1];
    if (high === undefined || low === undefined) return null;
    const segmentLength = high * 256 + low;
    if (segmentLength < 2) return null;
    const end = pos + segmentLength;
    if (end > length) return null;

    if (marker === MARKER_APP1) {
      const payloadStart = pos + 2;
      if (hasExifIdentifier(bytes, payloadStart, end)) {
        return bytes.subarray(payloadStart + EXIF_IDENTIFIER.length, end);
      }
    }
    pos = end;
  }
  return null;
}