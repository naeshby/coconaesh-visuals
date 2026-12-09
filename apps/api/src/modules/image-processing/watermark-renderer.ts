import type { Dimensions } from "./image-sizing.js";

/** A picture to lay over a derivative, with its position (in pixels from the top-left corner). */
export interface WatermarkOverlay {
  /** An encoded image with transparency, for example a PNG. */
  input: Buffer;
  left: number;
  top: number;
}

/**
 * Draws the watermark for an output of a given size. The text renderer is the
 * first implementation, and a logo renderer can replace it without changing
 * the pipeline.
 */
export interface WatermarkRenderer {
  /**
   * Identifies the watermark settings. Stored with each derivative (the
   * watermarkProfile column) so stale files can be found when the watermark changes.
   */
  readonly profile: string;
  render(output: Dimensions): Promise<WatermarkOverlay>;
}