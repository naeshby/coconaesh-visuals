/**
 * Test-only helpers that build JPEG and TIFF byte structures by hand, so tests
 * can create exact, including deliberately broken, files. Not used by production code.
 */

export const SOI = Uint8Array.of(0xff, 0xd8);
export const EOI = Uint8Array.of(0xff, 0xd9);
export const EXIF_IDENTIFIER = Uint8Array.of(0x45, 0x78, 0x69, 0x66, 0x00, 0x00);

export const TAG_IFD0_DATE_TIME = 0x0132;
export const TAG_EXIF_POINTER = 0x8769;
export const TAG_GPS_POINTER = 0x8825;
export const TAG_DATE_TIME_ORIGINAL = 0x9003;
export const TAG_DATE_TIME_DIGITIZED = 0x9004;

export function ascii(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) out[i] = text.charCodeAt(i) & 0xff;
  return out;
}

export function concat(...parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const part of parts) total += part.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** A marker segment: FF, marker code, two-byte big-endian length (counting itself), payload. */
export function segment(marker: number, payload: Uint8Array): Uint8Array {
  const length = payload.length + 2;
  if (length > 0xffff) throw new RangeError("A JPEG segment payload cannot exceed 65,533 bytes.");
  return concat(Uint8Array.of(0xff, marker, length >> 8, length & 0xff), payload);
}

/** An APP1 segment holding the Exif identifier followed by the given TIFF bytes. */
export function exifApp1(tiff: Uint8Array): Uint8Array {
  return segment(0xe1, concat(EXIF_IDENTIFIER, tiff));
}

/** An APP1 segment that holds XMP rather than Exif. */
export function xmpApp1(): Uint8Array {
  return segment(0xe1, concat(ascii("http://ns.adobe.com/xap/1.0/\0"), ascii("<x:xmpmeta/>")));
}

/** A JFIF APP0 segment. */
export function jfifApp0(): Uint8Array {
  return segment(0xe0, Uint8Array.of(0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00));
}

/** A start-of-scan segment followed by a few bytes standing in for image data. */
export function scanData(): Uint8Array {
  return concat(segment(0xda, Uint8Array.of(0x00)), Uint8Array.of(0x12, 0x34, 0x56));
}

/** SOI followed by the given parts. */
export function jpeg(...parts: Uint8Array[]): Uint8Array {
  return concat(SOI, ...parts);
}

// ---------------------------------------------------------------------------
// TIFF construction
// ---------------------------------------------------------------------------

export type ByteOrder = "II" | "MM";
export type IfdName = "ifd0" | "exif" | "gps";

export interface EntrySpec {
  tag: number;
  type: number;
  count: number;
  /** Stored after the IFDs; the entry's value field becomes the offset of these bytes. */
  data?: Uint8Array;
  /** Written as the raw 32-bit value field (an inline value, or a deliberately bad offset). */
  value?: number;
  /** The value field becomes the offset of the named IFD in this file. */
  pointsTo?: IfdName;
}

export interface TiffSpec {
  order?: ByteOrder;
  magic?: number;
  ifd0Offset?: number;
  ifd0: EntrySpec[];
  /** Overrides the entry count written at the start of IFD0. */
  ifd0DeclaredCount?: number;
  exif?: EntrySpec[];
  exifDeclaredCount?: number;
  gps?: EntrySpec[];
  gpsDeclaredCount?: number;
}

function u16(order: ByteOrder, value: number): Uint8Array {
  return order === "II"
    ? Uint8Array.of(value & 0xff, (value >> 8) & 0xff)
    : Uint8Array.of((value >> 8) & 0xff, value & 0xff);
}

function u32(order: ByteOrder, value: number): Uint8Array {
  const bytes = [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
  if (order === "MM") return Uint8Array.from(bytes);
  return Uint8Array.from(bytes.reverse());
}

/**
 * Lays out a TIFF as: header, IFD0, Exif IFD, GPS IFD, then out-of-line data.
 * Every override exists so tests can write structures that are wrong on purpose.
 */
export function buildTiff(spec: TiffSpec): Uint8Array {
  const order = spec.order ?? "II";
  const w16 = (value: number) => u16(order, value);
  const w32 = (value: number) => u32(order, value);

  const ifds: Array<{ name: IfdName; entries: EntrySpec[]; declared: number }> = [
    { name: "ifd0", entries: spec.ifd0, declared: spec.ifd0DeclaredCount ?? spec.ifd0.length },
  ];
  if (spec.exif) {
    ifds.push({ name: "exif", entries: spec.exif, declared: spec.exifDeclaredCount ?? spec.exif.length });
  }
  if (spec.gps) {
    ifds.push({ name: "gps", entries: spec.gps, declared: spec.gpsDeclaredCount ?? spec.gps.length });
  }

  const starts = new Map<IfdName, number>();
  let cursor = 8;
  for (const ifd of ifds) {
    starts.set(ifd.name, cursor);
    cursor += 2 + ifd.entries.length * 12 + 4;
  }

  const dataParts: Uint8Array[] = [];
  let dataCursor = cursor;
  const tables: Uint8Array[] = [];
  for (const ifd of ifds) {
    const rows: Uint8Array[] = [w16(ifd.declared)];
    for (const entry of ifd.entries) {
      let field: Uint8Array;
      if (entry.data !== undefined) {
        field = w32(dataCursor);
        dataParts.push(entry.data);
        dataCursor += entry.data.length;
        if (entry.data.length % 2 === 1) {
          dataParts.push(Uint8Array.of(0));
          dataCursor += 1;
        }
      } else if (entry.pointsTo !== undefined) {
        field = w32(starts.get(entry.pointsTo) ?? 0xfffffff0);
      } else {
        field = w32(entry.value ?? 0);
      }
      rows.push(concat(w16(entry.tag), w16(entry.type), w32(entry.count), field));
    }
    rows.push(w32(0));
    tables.push(concat(...rows));
  }

  const header = concat(ascii(spec.order ?? "II"), w16(spec.magic ?? 42), w32(spec.ifd0Offset ?? 8));
  return concat(header, ...tables, ...dataParts);
}

/** An ASCII entry holding the text plus a terminating zero byte. */
export function textEntry(tag: number, text: string): EntrySpec {
  const data = concat(ascii(text), Uint8Array.of(0));
  return { tag, type: 2, count: data.length, data };
}

/** An ASCII date entry. With `terminated: false` the zero byte is left off (count 19). */
export function dateEntry(tag: number, text: string, options: { terminated?: boolean } = {}): EntrySpec {
  const data = options.terminated === false ? ascii(text) : concat(ascii(text), Uint8Array.of(0));
  return { tag, type: 2, count: data.length, data };
}

/** The IFD0 entry that points at the Exif IFD. */
export function exifPointer(): EntrySpec {
  return { tag: TAG_EXIF_POINTER, type: 4, count: 1, pointsTo: "exif" };
}

/** A TIFF whose IFD0 points at an Exif IFD holding the given date strings. */
export function tiffWithDates(
  options: {
    order?: ByteOrder;
    original?: string;
    digitized?: string;
    magic?: number;
    ifd0Offset?: number;
    ifd0DeclaredCount?: number;
    exifDeclaredCount?: number;
  } = {},
): Uint8Array {
  const exif: EntrySpec[] = [];
  if (options.original !== undefined) exif.push(dateEntry(TAG_DATE_TIME_ORIGINAL, options.original));
  if (options.digitized !== undefined) exif.push(dateEntry(TAG_DATE_TIME_DIGITIZED, options.digitized));
  return buildTiff({ ...options, ifd0: [exifPointer()], exif });
}