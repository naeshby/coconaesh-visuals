import { z } from "zod";

/**
 * Settings for the reliability rules around photograph processing.
 *
 * Kept apart from the image settings: these say how many times and how long
 * to try, not how an image is made. An invalid value is refused here, when the
 * configuration is resolved at start-up, and never while a photograph is
 * being processed.
 */
export const photoProcessingConfigSchema = z.strictObject({
  /** Total processing attempts allowed for one photograph. The first attempt counts. */
  maxAttempts: z.number().int().min(1).max(10),
  /** Work that has been PROCESSING for longer than this many minutes may be claimed again. */
  staleAfterMinutes: z.number().int().min(1).max(1440),
});
export type PhotoProcessingConfig = z.infer<typeof photoProcessingConfigSchema>;

/** The owner-approved starting values. */
export const defaultPhotoProcessingConfig: PhotoProcessingConfig = {
  maxAttempts: 3,
  staleAfterMinutes: 10,
};

/** Applies overrides to the defaults, then validates. Throws if anything is invalid. Undefined overrides are ignored. */
export function resolvePhotoProcessingConfig(
  overrides: Partial<PhotoProcessingConfig> = {},
): PhotoProcessingConfig {
  const defined = Object.fromEntries(
    Object.entries(overrides).filter(([, value]) => value !== undefined),
  );
  return photoProcessingConfigSchema.parse({ ...defaultPhotoProcessingConfig, ...defined });
}

export function staleAfterMs(config: Pick<PhotoProcessingConfig, "staleAfterMinutes">): number {
  return config.staleAfterMinutes * 60_000;
}
