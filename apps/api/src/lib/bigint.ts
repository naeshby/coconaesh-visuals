/**
 * Prisma returns BigInt columns (file sizes) as JavaScript `bigint`, which
 * JSON.stringify refuses to serialise. The API converts them to plain numbers
 * at its boundary with this helper. A number is exact up to about 9 petabytes,
 * far beyond any file, and the helper throws rather than ever losing precision.
 */
export function bigintToSafeNumber(value: bigint, label = "value"): number {
  if (
    value > BigInt(Number.MAX_SAFE_INTEGER) ||
    value < BigInt(Number.MIN_SAFE_INTEGER)
  ) {
    throw new RangeError(`${label} is outside the safe integer range`);
  }
  return Number(value);
}