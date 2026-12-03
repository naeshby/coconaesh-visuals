import { describe, expect, it } from "vitest";
import {
  MAX_KEY_LENGTH,
  assertValidStorageKey,
  assertValidStoragePrefix,
} from "./storage-key.js";
import { StorageInvalidKeyError } from "./storage.errors.js";

describe("assertValidStorageKey", () => {
  it.each([
    "photo.jpg",
    "3f2b8c1e-5d4a-4e7b-9a6c-1d2e3f4a5b6c/original.jpg",
    "3f2b8c1e-5d4a-4e7b-9a6c-1d2e3f4a5b6c/watermarked/display.webp",
    "_internal/file_1.tar.gz",
    "a",
  ])("accepts %s", (key) => {
    expect(() => assertValidStorageKey(key)).not.toThrow();
  });

  it.each([
    ["an empty key", ""],
    ["a leading slash (absolute path)", "/etc/passwd"],
    ["a Windows drive path", "C:/Windows/system.ini"],
    ["parent traversal", "../secret.jpg"],
    ["nested parent traversal", "a/../../secret.jpg"],
    ["a current-directory segment", "a/./b.jpg"],
    ["a doubled slash", "a//b.jpg"],
    ["a trailing slash", "folder/"],
    ["a backslash", "a\\b.jpg"],
    ["a backslash traversal", "..\\secret.jpg"],
    ["a null byte", "photo.jpg\0.png"],
    ["a newline", "photo\n.jpg"],
    ["a space", "my photo.jpg"],
    ["a percent-encoded traversal", "%2e%2e/secret.jpg"],
    ["a hidden segment", ".hidden"],
    ["a hidden temporary-style name", "folder/.tmp-1234"],
    ["a non-ASCII character", "café.jpg"],
    ["an over-long key", "a".repeat(MAX_KEY_LENGTH + 1)],
    ["an over-long segment", "a".repeat(201)],
  ])("rejects %s", (_label, key) => {
    expect(() => assertValidStorageKey(key)).toThrow(StorageInvalidKeyError);
  });

  it.each([undefined, null, 42, {}, ["a"]])("rejects non-string %j", (key) => {
    expect(() => assertValidStorageKey(key)).toThrow(StorageInvalidKeyError);
  });
});

describe("assertValidStoragePrefix", () => {
  it("accepts an empty prefix and a directory-style key", () => {
    expect(() => assertValidStoragePrefix("")).not.toThrow();
    expect(() => assertValidStoragePrefix("3f2b8c1e/watermarked")).not.toThrow();
  });

  it("rejects traversal and trailing slashes", () => {
    expect(() => assertValidStoragePrefix("..")).toThrow(StorageInvalidKeyError);
    expect(() => assertValidStoragePrefix("a/")).toThrow(StorageInvalidKeyError);
  });
});