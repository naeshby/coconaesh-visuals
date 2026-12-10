import { createHash } from "node:crypto";
import type { WatermarkConfig } from "./image-processing.config.js";

/** JSON with sorted keys, so the same settings always produce the same text. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value);
}

/**
 * A short identifier for a watermark configuration, such as "text-3fa91c07b2de".
 * It is stored with each watermarked derivative (the watermarkProfile column),
 * so files made with an older watermark can be found and regenerated when the
 * watermark or logo changes.
 */
export function computeWatermarkProfile(config: WatermarkConfig): string {
  const digest = createHash("sha256").update(stableStringify(config)).digest("hex");
  return `${config.kind}-${digest.slice(0, 12)}`;
}