/**
 * The version of the derivative-making pipeline, and the fixed behaviours it
 * applies to every derivative. Both are hashed into each processing profile.
 *
 * Bump PIPELINE_VERSION whenever the output of the pipeline changes in a way
 * the profile cannot see on its own. In particular, bump it when:
 *   - the pipeline's own code changes how pixels are produced;
 *   - Sharp or libvips is upgraded and the upgrade changes, or may materially
 *     change, the encoded output (the versions are deliberately NOT part of the
 *     profile, so only this number can mark old files outdated);
 *   - the watermark font file is replaced under the same file name (the profile
 *     hashes the configured path, not the font's bytes).
 * sharp-versions.guard.test.ts fails when the reviewed Sharp or libvips versions
 * change, to prompt that decision.
 *
 * DEVELOPMENT PLACEHOLDER: until Phase 2A.5 batch 3b, image-pipeline.ts does not
 * read PIPELINE_BEHAVIOUR. Batch 3b makes the pipeline use it.
 */
export const PIPELINE_VERSION = 1;

export interface PipelineBehaviour {
  readonly colourSpace: string;
  readonly autoOrient: boolean;
  readonly metadata: string;
  /** Recorded for the profile. The no-enlargement rule itself lives in image-sizing.ts. */
  readonly enlargement: boolean;
  readonly resizeFit: string;
}

export const PIPELINE_BEHAVIOUR: PipelineBehaviour = Object.freeze({
  colourSpace: "srgb",
  autoOrient: true,
  metadata: "none",
  enlargement: false,
  resizeFit: "fill",
});