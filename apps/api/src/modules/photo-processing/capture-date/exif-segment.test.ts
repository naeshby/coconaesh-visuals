import { describe, expect, it } from "vitest";
import {
  EOI,
  SOI,
  ascii,
  concat,
  exifApp1,
  jfifApp0,
  jpeg,
  scanData,
  segment,
  xmpApp1,
} from "../../../test/exif-binary-builder.js";
import { findExifTiffRegion } from "./exif-segment.js";

const tiff = Uint8Array.of(1, 2, 3, 4, 5, 6, 7, 8);
const otherTiff = Uint8Array.of(9, 9, 9);
const exif = exifApp1(tiff);

const bytesOf = (region: Uint8Array | null): number[] | null =>
  region === null ? null : Array.from(region);

describe("findExifTiffRegion", () => {
  it("returns the TIFF bytes that follow the Exif identifier", () => {
    expect(bytesOf(findExifTiffRegion(jpeg(exif)))).toEqual(Array.from(tiff));
  });

  it("returns only the declared segment, not the bytes after it", () => {
    expect(bytesOf(findExifTiffRegion(jpeg(exif, ascii("TRAILING"))))).toEqual(Array.from(tiff));
  });

  it("skips a JFIF segment before the Exif segment", () => {
    expect(bytesOf(findExifTiffRegion(jpeg(jfifApp0(), exif)))).toEqual(Array.from(tiff));
  });

  it("skips an XMP APP1 segment before the Exif segment", () => {
    expect(bytesOf(findExifTiffRegion(jpeg(xmpApp1(), exif)))).toEqual(Array.from(tiff));
  });

  it("skips fill bytes before a marker", () => {
    const fill = Uint8Array.of(0xff, 0xff, 0xff);
    expect(bytesOf(findExifTiffRegion(jpeg(fill, exif)))).toEqual(Array.from(tiff));
  });

  it.each([0x01, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7])(
    "skips the standalone marker %d",
    (marker) => {
      const standalone = Uint8Array.of(0xff, marker);
      expect(bytesOf(findExifTiffRegion(jpeg(standalone, exif)))).toEqual(Array.from(tiff));
    },
  );

  it("considers only the first Exif segment", () => {
    expect(bytesOf(findExifTiffRegion(jpeg(exif, exifApp1(otherTiff))))).toEqual(Array.from(tiff));
  });

  it("returns an empty region for an empty first Exif segment and ignores later ones", () => {
    const empty = exifApp1(new Uint8Array(0));
    expect(bytesOf(findExifTiffRegion(jpeg(empty, exif)))).toEqual([]);
  });

  it("finds nothing when there is no Exif segment", () => {
    expect(findExifTiffRegion(jpeg(jfifApp0(), xmpApp1()))).toBeNull();
  });

  it("stops at the start of scan", () => {
    expect(findExifTiffRegion(jpeg(segment(0xda, Uint8Array.of(0x00)), exif))).toBeNull();
  });

  it("stops at the end of image", () => {
    expect(findExifTiffRegion(jpeg(EOI, exif))).toBeNull();
  });

  it("does not accept an identifier that would run past the declared segment end", () => {
    // Declared payload is five bytes ("Exif" and one zero); a sixth zero byte follows the segment.
    const short = concat(Uint8Array.of(0xff, 0xe1, 0x00, 0x07), ascii("Exif\0"), Uint8Array.of(0x00));
    expect(findExifTiffRegion(jpeg(short))).toBeNull();
  });

  it("examines at most 1,000 markers", () => {
    const filler = segment(0xe0, ascii("x"));
    const withFillers = (count: number) =>
      jpeg(...Array.from({ length: count }, () => filler), exif);
    expect(bytesOf(findExifTiffRegion(withFillers(999)))).toEqual(Array.from(tiff));
    expect(findExifTiffRegion(withFillers(1000))).toBeNull();
  });

  it("returns null for every truncation before the Exif segment ends and the region after", () => {
    const head = jpeg(jfifApp0());
    const full = concat(head, exif, scanData());
    const exifEnd = head.length + exif.length;
    for (let cut = 0; cut <= full.length; cut += 1) {
      const result = findExifTiffRegion(full.subarray(0, cut));
      expect(bytesOf(result)).toEqual(cut >= exifEnd ? Array.from(tiff) : null);
    }
  });

  it.each([
    ["an empty buffer", new Uint8Array(0)],
    ["a single FF byte", Uint8Array.of(0xff)],
    ["a PNG signature", Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)],
    ["SOI alone", SOI],
    ["a second SOI directly after the first", concat(SOI, SOI, exif)],
    ["a second SOI between segments", concat(SOI, jfifApp0(), SOI, exif)],
    ["an FF 00 marker prefix", concat(SOI, Uint8Array.of(0xff, 0x00), exif)],
    ["a stray byte where a marker should start", concat(SOI, Uint8Array.of(0x12), exif)],
    ["a marker with no length field", concat(SOI, Uint8Array.of(0xff, 0xe1))],
    ["a marker with half a length field", concat(SOI, Uint8Array.of(0xff, 0xe1, 0x00))],
    ["a segment length of zero", concat(SOI, Uint8Array.of(0xff, 0xe1, 0x00, 0x00), exif)],
    ["a segment length of one", concat(SOI, Uint8Array.of(0xff, 0xe1, 0x00, 0x01), exif)],
    ["a segment that ends one byte past the buffer", concat(SOI, exif.subarray(0, exif.length - 1))],
    ["fill bytes with no marker code after them", concat(SOI, Uint8Array.of(0xff, 0xff, 0xff))],
  ])("rejects %s", (_name, bytes) => {
    expect(findExifTiffRegion(bytes)).toBeNull();
  });
});