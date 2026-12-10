import { describe, expect, it, vi } from "vitest";
import {
  TAG_DATE_TIME_DIGITIZED,
  TAG_DATE_TIME_ORIGINAL,
  TAG_GPS_POINTER,
  TAG_IFD0_DATE_TIME,
  TAG_EXIF_POINTER,
  ascii,
  buildTiff,
  concat,
  dateEntry,
  exifApp1,
  exifPointer,
  jfifApp0,
  jpeg,
  scanData,
  textEntry,
  tiffWithDates,
  xmpApp1,
} from "../../../test/exif-binary-builder.js";
import type { ByteOrder, EntrySpec } from "../../../test/exif-binary-builder.js";
import { readCaptureDate } from "./exif-capture-date.js";

const NOW = new Date("2026-12-10T10:00:00Z");
const options = { now: () => NOW };
const D = "2026:08:24 12:55:08";
const D_RESULT = "2026-08-24";
const BLANK = "    :  :  " + " " + "  :  :  ";
const DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/;
const DATE_BYTES = concat(ascii(D), Uint8Array.of(0));

const file = (tiff: Uint8Array): Uint8Array => jpeg(exifApp1(tiff));
const read = (tiff: Uint8Array): string | null => readCaptureDate(file(tiff), options);

function mutate(bytes: Uint8Array, changes: Record<number, number>): Uint8Array {
  const copy = bytes.slice();
  for (const [offset, value] of Object.entries(changes)) copy[Number(offset)] = value;
  return copy;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Every kind of other metadata, including location data that holds date-like text. */
function kitchenSink(order: ByteOrder): Uint8Array {
  return buildTiff({
    order,
    ifd0: [
      textEntry(0x010f, "SECRET-MAKE"),
      textEntry(0x0110, "SECRET-MODEL"),
      textEntry(0x0131, "SECRET-SOFTWARE"),
      textEntry(0x8298, "SECRET-COPYRIGHT"),
      dateEntry(TAG_IFD0_DATE_TIME, "2020:01:01 00:00:00"),
      exifPointer(),
      { tag: TAG_GPS_POINTER, type: 4, count: 1, pointsTo: "gps" },
    ],
    exif: [
      dateEntry(TAG_DATE_TIME_ORIGINAL, D),
      dateEntry(TAG_DATE_TIME_DIGITIZED, "2026:08:25 09:00:00"),
    ],
    gps: [
      textEntry(0x0001, "N"),
      { tag: 0x0002, type: 5, count: 3, data: new Uint8Array(24) },
      textEntry(0x001d, "2019:02:02"),
      dateEntry(TAG_DATE_TIME_ORIGINAL, "2019:03:03 03:03:03"),
    ],
  });
}

describe("readCaptureDate: valid files", () => {
  it.each(["II", "MM"] as const)("reads DateTimeOriginal in %s byte order", (order) => {
    expect(read(tiffWithDates({ order, original: D }))).toBe(D_RESULT);
  });

  it("falls back to DateTimeDigitized when Original is absent", () => {
    expect(read(tiffWithDates({ digitized: "2026:08:25 09:00:00" }))).toBe("2026-08-25");
  });

  it("prefers Original when both are present and different", () => {
    expect(read(tiffWithDates({ original: D, digitized: "2026:08:25 09:00:00" }))).toBe(D_RESULT);
  });

  it("falls back to Digitized when Original is malformed", () => {
    expect(read(tiffWithDates({ original: "2026:13:99 12:00:00", digitized: "2026:08:25 09:00:00" }))).toBe(
      "2026-08-25",
    );
  });

  it("falls back to Digitized when Original is before 1990", () => {
    expect(read(tiffWithDates({ original: "1989:12:31 12:00:00", digitized: "2026:08:25 09:00:00" }))).toBe(
      "2026-08-25",
    );
  });

  it("accepts a 19-byte date that has no terminator", () => {
    const tiff = buildTiff({
      ifd0: [exifPointer()],
      exif: [dateEntry(TAG_DATE_TIME_ORIGINAL, D, { terminated: false })],
    });
    expect(read(tiff)).toBe(D_RESULT);
  });

  it("uses the first entry when a tag appears twice", () => {
    const tiff = buildTiff({
      ifd0: [exifPointer()],
      exif: [
        dateEntry(TAG_DATE_TIME_ORIGINAL, D),
        dateEntry(TAG_DATE_TIME_ORIGINAL, "2026:08:25 09:00:00"),
      ],
    });
    expect(read(tiff)).toBe(D_RESULT);
  });

  it("finds the Exif pointer when it is not the first entry of IFD0", () => {
    const tiff = buildTiff({
      ifd0: [textEntry(0x010f, "X"), textEntry(0x0110, "Y"), exifPointer()],
      exif: [dateEntry(TAG_DATE_TIME_ORIGINAL, D)],
    });
    expect(read(tiff)).toBe(D_RESULT);
  });

  it("returns null when neither date is present", () => {
    expect(read(tiffWithDates({}))).toBeNull();
  });

  it.each([
    ["a JPEG with no Exif segment", jpeg(jfifApp0())],
    ["a PNG signature", Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)],
    ["an empty buffer", new Uint8Array(0)],
  ])("returns null for %s", (_name, bytes) => {
    expect(readCaptureDate(bytes, options)).toBeNull();
  });

  it("considers only the first Exif segment, even when it has no date", () => {
    const bytes = jpeg(exifApp1(tiffWithDates({})), exifApp1(tiffWithDates({ original: D })));
    expect(readCaptureDate(bytes, options)).toBeNull();
  });

  it("skips an XMP segment that comes before the Exif segment", () => {
    const bytes = jpeg(xmpApp1(), exifApp1(tiffWithDates({ original: D })));
    expect(readCaptureDate(bytes, options)).toBe(D_RESULT);
  });

  it("ignores the IFD0 DateTime tag when it is the only date", () => {
    const tiff = buildTiff({ ifd0: [dateEntry(TAG_IFD0_DATE_TIME, D)] });
    expect(read(tiff)).toBeNull();
  });

  it("does not return the IFD0 DateTime tag when Exif dates exist", () => {
    const tiff = buildTiff({
      ifd0: [dateEntry(TAG_IFD0_DATE_TIME, "2020:01:01 00:00:00"), exifPointer()],
      exif: [dateEntry(TAG_DATE_TIME_ORIGINAL, D)],
    });
    expect(read(tiff)).toBe(D_RESULT);
  });
});

describe("readCaptureDate: location data and privacy", () => {
  it("returns null when only the location table holds date-like text", () => {
    const tiff = buildTiff({
      ifd0: [{ tag: TAG_GPS_POINTER, type: 4, count: 1, pointsTo: "gps" }],
      gps: [
        dateEntry(TAG_DATE_TIME_ORIGINAL, "2019:03:03 03:03:03"),
        dateEntry(TAG_DATE_TIME_DIGITIZED, "2019:04:04 04:04:04"),
        textEntry(0x001d, "2019:02:02"),
      ],
    });
    expect(read(tiff)).toBeNull();
  });

  it("is not affected by a location pointer that leads to nowhere", () => {
    const tiff = buildTiff({
      ifd0: [exifPointer(), { tag: TAG_GPS_POINTER, type: 4, count: 1, value: 0xfffffff0 }],
      exif: [dateEntry(TAG_DATE_TIME_ORIGINAL, D)],
    });
    expect(read(tiff)).toBe(D_RESULT);
  });

  it("returns only the Exif date when every other kind of metadata is present", () => {
    expect(read(kitchenSink("II"))).toBe(D_RESULT);
    expect(read(kitchenSink("MM"))).toBe(D_RESULT);
  });

  it("writes nothing to the console or standard streams while reading", () => {
    const spies = [
      vi.spyOn(console, "log"),
      vi.spyOn(console, "info"),
      vi.spyOn(console, "warn"),
      vi.spyOn(console, "error"),
      vi.spyOn(console, "debug"),
      vi.spyOn(process.stdout, "write"),
      vi.spyOn(process.stderr, "write"),
    ];
    try {
      const good = file(kitchenSink("II"));
      readCaptureDate(good, options);
      readCaptureDate(good.subarray(0, 40), options);
      readCaptureDate(mutate(good, { 30: 0xff, 31: 0xff, 40: 0x00 }), options);
      readCaptureDate(new Uint8Array(0), options);
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("returns only a date string or null for every kind of input", () => {
    const inputs: Uint8Array[] = [
      file(kitchenSink("II")),
      file(kitchenSink("MM")),
      file(tiffWithDates({})),
      file(tiffWithDates({ original: "not a date at all" })),
      jpeg(jfifApp0()),
      new Uint8Array(0),
    ];
    for (const input of inputs) {
      const result = readCaptureDate(input, options);
      expect(result === null || (typeof result === "string" && DATE_FORMAT.test(result))).toBe(true);
    }
  });
});

describe("readCaptureDate: invalid headers", () => {
  const valid = tiffWithDates({ original: D });

  it.each([
    ["an unknown byte-order mark", mutate(valid, { 0: 0x58, 1: 0x58 })],
    ["a wrong magic number", tiffWithDates({ original: D, magic: 43 })],
    ["a magic number in the other byte order", mutate(valid, { 0: 0x4d, 1: 0x4d })],
    ["an IFD0 offset of zero", tiffWithDates({ original: D, ifd0Offset: 0 })],
    ["an IFD0 offset inside the header", tiffWithDates({ original: D, ifd0Offset: 7 })],
    ["an IFD0 offset far past the end", tiffWithDates({ original: D, ifd0Offset: 0x7fffffff })],
    ["a region of seven bytes", valid.subarray(0, 7)],
    ["an empty region", new Uint8Array(0)],
  ])("rejects %s", (_name, tiff) => {
    expect(read(tiff)).toBeNull();
  });
});

describe("readCaptureDate: invalid offsets, counts and types", () => {
  it.each([
    ["IFD0 declares 65,535 entries", tiffWithDates({ original: D, ifd0DeclaredCount: 65535 })],
    ["the Exif IFD declares 65,535 entries", tiffWithDates({ original: D, exifDeclaredCount: 65535 })],
  ])("rejects a file where %s", (_name, tiff) => {
    expect(read(tiff)).toBeNull();
  });

  it.each([0, 4, 7, 0xfffffff0, 0xffffffff])("rejects an Exif pointer to offset %i", (value) => {
    const tiff = buildTiff({ ifd0: [{ tag: TAG_EXIF_POINTER, type: 4, count: 1, value }] });
    expect(read(tiff)).toBeNull();
  });

  it.each([
    [3, 1],
    [4, 2],
    [4, 0],
  ])("rejects an Exif pointer entry of type %i and count %i", (type, count) => {
    const tiff = buildTiff({
      ifd0: [{ tag: TAG_EXIF_POINTER, type, count, pointsTo: "exif" }],
      exif: [dateEntry(TAG_DATE_TIME_ORIGINAL, D)],
    });
    expect(read(tiff)).toBeNull();
  });

  const dateEntries: Array<[string, EntrySpec]> = [
    ["type SHORT", { tag: TAG_DATE_TIME_ORIGINAL, type: 3, count: 20, data: DATE_BYTES }],
    ["type UNDEFINED", { tag: TAG_DATE_TIME_ORIGINAL, type: 7, count: 20, data: DATE_BYTES }],
    ["a count of 0", { tag: TAG_DATE_TIME_ORIGINAL, type: 2, count: 0, data: DATE_BYTES }],
    ["a count of 18", { tag: TAG_DATE_TIME_ORIGINAL, type: 2, count: 18, data: DATE_BYTES }],
    ["a count of 21", { tag: TAG_DATE_TIME_ORIGINAL, type: 2, count: 21, data: DATE_BYTES }],
    ["a count of 4,294,967,295", { tag: TAG_DATE_TIME_ORIGINAL, type: 2, count: 0xffffffff, data: DATE_BYTES }],
    ["an offset of 4", { tag: TAG_DATE_TIME_ORIGINAL, type: 2, count: 20, value: 4 }],
    ["an offset of 7", { tag: TAG_DATE_TIME_ORIGINAL, type: 2, count: 20, value: 7 }],
    ["an offset far past the end", { tag: TAG_DATE_TIME_ORIGINAL, type: 2, count: 20, value: 0xfffffff0 }],
  ];

  it.each(dateEntries)("rejects a date entry with %s", (_name, entry) => {
    expect(read(buildTiff({ ifd0: [exifPointer()], exif: [entry] }))).toBeNull();
  });

  it("rejects a date that contains a non-ASCII byte", () => {
    const data = concat(ascii(D), Uint8Array.of(0));
    data[5] = 0xe9;
    const tiff = buildTiff({
      ifd0: [exifPointer()],
      exif: [{ tag: TAG_DATE_TIME_ORIGINAL, type: 2, count: 20, data }],
    });
    expect(read(tiff)).toBeNull();
  });
});

describe("readCaptureDate: malformed and implausible dates", () => {
  it.each([
    "2026-08-24 12:55:08",
    "2026:13:01 10:00:00",
    "2026:02:30 10:00:00",
    "2026:08:24 25:00:00",
    BLANK,
    "abcd:ef:gh ij:kl:mn",
  ])("returns null for the date text %j", (text) => {
    expect(read(tiffWithDates({ original: text }))).toBeNull();
  });

  it.each([
    ["1989:12:31 23:59:59", null],
    ["1990:01:01 00:00:00", "1990-01-01"],
  ])("handles the 1990 boundary: %s gives %s", (text, expected) => {
    expect(read(tiffWithDates({ original: text }))).toBe(expected);
  });

  it.each([
    ["2026-12-10T18:29:59Z", null],
    ["2026-12-10T18:30:00Z", "2026-12-12"],
  ])("handles the Kolkata tomorrow boundary at %s", (instant, expected) => {
    const bytes = file(tiffWithDates({ original: "2026:12:12 09:00:00" }));
    expect(readCaptureDate(bytes, { now: () => new Date(instant) })).toBe(expected);
  });

  it("throws a RangeError for an invalid clock instead of hiding it", () => {
    const bytes = file(tiffWithDates({ original: D }));
    expect(() => readCaptureDate(bytes, { now: () => new Date(Number.NaN) })).toThrow(RangeError);
  });
});

describe("readCaptureDate: truncation and fuzzing", () => {
  it("handles a whole file cut at every length", () => {
    const head = jpeg(jfifApp0(), exifApp1(tiffWithDates({ original: D })));
    const full = concat(head, scanData());
    for (let cut = 0; cut <= full.length; cut += 1) {
      expect(readCaptureDate(full.subarray(0, cut), options)).toBe(cut >= head.length ? D_RESULT : null);
    }
  });

  it("handles the TIFF data cut at every length", () => {
    const tiff = tiffWithDates({ original: D });
    for (let cut = 0; cut <= tiff.length; cut += 1) {
      expect(read(tiff.subarray(0, cut))).toBe(cut === tiff.length ? D_RESULT : null);
    }
  });

  it.each(["II", "MM"] as const)("never throws and never invents a value when bytes are flipped (%s)", (order) => {
    const base = jpeg(jfifApp0(), exifApp1(kitchenSink(order)), scanData());
    expect(readCaptureDate(base, options)).toBe(D_RESULT);

    const random = mulberry32(order === "II" ? 20261210 : 20261211);
    for (let i = 0; i < 4000; i += 1) {
      const copy = base.slice();
      const flips = 1 + Math.floor(random() * 3);
      for (let f = 0; f < flips; f += 1) {
        copy[Math.floor(random() * copy.length)] = Math.floor(random() * 256);
      }
      const result = readCaptureDate(copy, options);
      expect(result === null || DATE_FORMAT.test(result)).toBe(true);
    }
  });
});