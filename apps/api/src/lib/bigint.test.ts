import { describe, expect, it } from "vitest";
import { bigintToSafeNumber } from "./bigint.js";

describe("bigintToSafeNumber", () => {
  it("converts typical file sizes exactly", () => {
    expect(bigintToSafeNumber(0n)).toBe(0);
    expect(bigintToSafeNumber(20_971_520n)).toBe(20_971_520);
    expect(bigintToSafeNumber(3_000_000_000n)).toBe(3_000_000_000);
  });

  it("accepts the largest safe integer and rejects anything beyond it", () => {
    expect(bigintToSafeNumber(BigInt(Number.MAX_SAFE_INTEGER))).toBe(Number.MAX_SAFE_INTEGER);
    expect(() => bigintToSafeNumber(BigInt(Number.MAX_SAFE_INTEGER) + 1n)).toThrow(RangeError);
    expect(() => bigintToSafeNumber(BigInt(Number.MIN_SAFE_INTEGER) - 1n)).toThrow(RangeError);
  });

  it("names the value in the error message", () => {
    expect(() => bigintToSafeNumber(2n ** 70n, "originalSizeBytes")).toThrow(/originalSizeBytes/);
  });

  it("produces a value JSON can carry, unlike a bigint", () => {
    expect(() => JSON.stringify({ size: 5n })).toThrow(TypeError);
    expect(JSON.stringify({ size: bigintToSafeNumber(5n) })).toBe('{"size":5}');
  });
});