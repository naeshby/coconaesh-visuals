import sharp from "sharp";
import type { ImageProcessingConfig } from "./image-processing.config.js";

/**
 * Applies the configured thread and cache limits to Sharp. Call once at
 * start-up, before any image is processed. These are process-wide settings.
 */
export function applySharpRuntimeSettings(
  runtime: ImageProcessingConfig["runtime"],
): { threads: number } {
  sharp.cache({
    memory: runtime.cacheMemoryMb,
    files: runtime.cacheFiles,
    items: runtime.cacheItems,
  });
  const threads = sharp.concurrency(runtime.libvipsThreads);
  return { threads };
}