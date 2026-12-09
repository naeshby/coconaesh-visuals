import { PHOTO_DERIVATIVE_FORMATS, PHOTO_DERIVATIVE_VARIANTS } from "@coconaesh/types";
import { describe, expect, it } from "vitest";
import { assertValidStorageKey } from "../../lib/storage/storage-key.js";
import {
  FORMAT_CONTENT_TYPE,
  FORMAT_EXTENSION,
  derivativeStorageKey,
  originalStorageKey,
} from "./derivative-keys.js";

const ID = "3f2b8c1e-5d4a-4e7b-9a6c-1d2e3f4a5b6c";

describe("derivativeStorageKey", () => {
  it("builds <photoId>/<variant>.<extension>", () => {
    expect(derivativeStorageKey(ID, "WATERMARKED_DISPLAY", "AVIF")).toBe(`${ID}/watermarked-display.avif`);
    expect(derivativeStorageKey(ID, "WATERMARKED_THUMBNAIL", "WEBP")).toBe(`${ID}/watermarked-thumbnail.webp`);
    expect(derivativeStorageKey(ID, "LARGE", "JPEG")).toBe(`${ID}/large.jpg`);
  });

  it("produces a valid and unique storage key for every variant and format", () => {
    const keys = new Set<string>();
    for (const variant of PHOTO_DERIVATIVE_VARIANTS) {
      for (const format of PHOTO_DERIVATIVE_FORMATS) {
        const key = derivativeStorageKey(ID, variant, format);
        expect(() => assertValidStorageKey(key)).not.toThrow();
        keys.add(key);
      }
    }
    expect(keys.size).toBe(PHOTO_DERIVATIVE_VARIANTS.length * PHOTO_DERIVATIVE_FORMATS.length);
  });

  it("writes the photograph id in lower case", () => {
    expect(derivativeStorageKey(ID.toUpperCase(), "THUMBNAIL", "WEBP")).toBe(`${ID}/thumbnail.webp`);
  });

  it.each([
    ["an empty id", ""],
    ["text that is not a UUID", "not-a-uuid"],
    ["a path traversal attempt", "../secret"],
    ["an id with a path appended", `${ID}/extra`],
  ])("rejects %s", (_label, photoId) => {
    expect(() => derivativeStorageKey(photoId, "THUMBNAIL", "WEBP")).toThrow(TypeError);
  });
});

describe("originalStorageKey", () => {
  it("builds <photoId>/original.jpg, a valid storage key", () => {
    const key = originalStorageKey(ID, "jpg");

    expect(key).toBe(`${ID}/original.jpg`);
    expect(() => assertValidStorageKey(key)).not.toThrow();
  });
});

describe("format tables", () => {
  it("map every format to an extension and a content type", () => {
    expect(FORMAT_EXTENSION).toEqual({ AVIF: "avif", WEBP: "webp", JPEG: "jpg" });
    expect(FORMAT_CONTENT_TYPE).toEqual({
      AVIF: "image/avif",
      WEBP: "image/webp",
      JPEG: "image/jpeg",
    });
  });
});