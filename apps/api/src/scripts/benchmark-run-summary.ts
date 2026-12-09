import { z } from "zod";

/**
 * One line of the results file written by benchmark-pipeline.ts
 * (--results=...) and read by summarize-benchmark-runs.ts.
 */
export const runSummarySchema = z.object({
  startedAt: z.string(),
  avifEffort: z.number(),
  avifQuality: z.number(),
  threads: z.number(),
  files: z.number(),
  failures: z.number(),
  failedFiles: z.array(z.string()),
  totalSeconds: z.number(),
  averageSecondsPerPhoto: z.number(),
  slowestPhotoSeconds: z.number(),
  slowestPhoto: z.string(),
  avgDisplayAvifMs: z.number(),
  avgThumbnailAvifMs: z.number(),
  avgDisplayAvifKB: z.number(),
  avgThumbnailAvifKB: z.number(),
  /** Average over every AVIF file (thumbnails and display). */
  avgAvifKB: z.number(),
  totalOutputMB: z.number(),
  peakRssMB: z.number(),
  allOriginalsUnchanged: z.boolean(),
});
export type RunSummary = z.infer<typeof runSummarySchema>;