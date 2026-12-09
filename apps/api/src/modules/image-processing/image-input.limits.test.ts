import { describe, expect, it } from "vitest";
import { defaultImageProcessingConfig } from "./image-processing.config.js";
import {
  checkInputBytes,
  checkInputDimensions,
  detectImageFormat,
} from "./image-input.limits.js";

const limits = defaultImageProcessingConfig.limits;

const text = (value: string): number[] => Array.from(new TextEncoder().encode(value));
const bytes = (...values: number[]): Uint8Array => Uint8Array.from(values);

const JPEG = bytes(0xff, 0xd8, 0xff, 0xe1, 0, 0, 0, 0, 0, 0, 0, 0);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0);

describe("detectImageFormat", () => {
  it.each([
    ["jpeg", JPEG],
    ["png", PNG],
    ["webp", bytes(...text("RIFF"), 0, 0, 0, 0, ...text("WEBP"))],
    ["gif", bytes(...text("GIF89a"), 0, 0, 0, 0, 0, 0)],
    ["tiff", bytes(0x49, 0x49, 0x2a, 0x00, 0, 0, 0, 0, 0, 0, 0, 0)],
    ["heif", bytes(0, 0, 0, 0x18, ...text("ftyp"), ...text("avif"))],
    ["unknown", bytes(...text("Hello world!"))],
  ])("recognises %s by its first bytes", (expected, header) => {
    expect(detectImageFormat(header)).toBe(expected);
  });

  it("calls a too-short file unknown", () => {
    expect(detectImageFormat(bytes(0xff, 0xd8))).toBe("unknown");
  });
});

describe("checkInputBytes", () => {
  it("accepts a typical JPEG", () => {
    expect(checkInputBytes({ sizeBytes: 10 * 1024 * 1024, header: JPEG }, limits)).toEqual({ ok: true });
  });

  it("rejects an empty file", () => {
    expect(checkInputBytes({ sizeBytes: 0, header: JPEG }, limits)).toMatchObject({
      ok: false,
      code: "EMPTY_INPUT",
    });
  });

  it("accepts a file exactly at the size limit and rejects one byte over", () => {
    expect(checkInputBytes({ sizeBytes: limits.maxInputBytes, header: JPEG }, limits)).toEqual({ ok: true });
    expect(checkInputBytes({ sizeBytes: limits.maxInputBytes + 1, header: JPEG }, limits)).toMatchObject({
      ok: false,
      code: "INPUT_TOO_LARGE",
    });
  });

  it("rejects a file that is not an accepted type, whatever it is called", () => {
    expect(checkInputBytes({ sizeBytes: 1000, header: PNG }, limits)).toMatchObject({
      ok: false,
      code: "UNSUPPORTED_FORMAT",
    });
  });

  it("rejects a file with no recognisable signature", () => {
    expect(
      checkInputBytes({ sizeBytes: 1000, header: bytes(...text("Hello world!")) }, limits),
    ).toMatchObject({ ok: false, code: "UNSUPPORTED_FORMAT" });
  });

  it("accepts other types when the configuration allows them", () => {
    const permissive = { ...limits, allowedInputFormats: ["jpeg" as const, "png" as const] };

    expect(checkInputBytes({ sizeBytes: 1000, header: PNG }, permissive)).toEqual({ ok: true });
  });
});

describe("checkInputDimensions", () => {
  it("accepts a typical photograph", () => {
    expect(checkInputDimensions({ width: 6000, height: 4000 }, limits)).toEqual({ ok: true });
  });

  it("accepts exactly the pixel limit and rejects one step over", () => {
    expect(checkInputDimensions({ width: 12000, height: 10000 }, limits)).toEqual({ ok: true });
    expect(checkInputDimensions({ width: 12001, height: 10000 }, limits)).toMatchObject({
      ok: false,
      code: "TOO_MANY_PIXELS",
    });
  });

  it("rejects an image that is too small", () => {
    expect(checkInputDimensions({ width: 15, height: 100 }, limits)).toMatchObject({
      ok: false,
      code: "DIMENSIONS_TOO_SMALL",
    });
  });

  it("rejects a side longer than the maximum dimension", () => {
    expect(checkInputDimensions({ width: 70000, height: 100 }, limits)).toMatchObject({
      ok: false,
      code: "DIMENSIONS_TOO_LARGE",
    });
  });

  it.each([
    ["zero width", { width: 0, height: 100 }],
    ["a fractional width", { width: 100.5, height: 100 }],
    ["a negative width", { width: -1, height: 100 }],
    ["a width that is not a number", { width: Number.NaN, height: 100 }],
  ])("rejects %s", (_label, dimensions) => {
    expect(checkInputDimensions(dimensions, limits)).toMatchObject({
      ok: false,
      code: "INVALID_DIMENSIONS",
    });
  });
});