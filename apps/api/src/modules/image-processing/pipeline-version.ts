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
 * image-pipeline.ts reads PIPELINE_BEHAVIOUR: it applies the colour space and
 * the resize fit, and refuses values it cannot honour (see resolveBehaviour).
 * Changing a behaviour value changes every profile, so old files become outdated.
 */
export const PIPELINE_VERSION = 1;

export interface PipelineBehaviour {
  /** Must be "srgb". Passed to the pipeline's toColourspace call. */
  readonly colourSpace: string;
  /** Must be true: the sizing plan assumes oriented output. */
  readonly autoOrient: boolean;
  /** Must be "none": the pipeline never keeps metadata. */
  readonly metadata: string;
  /** Must be false: the sizing plan (image-sizing.ts) never enlarges. */
  readonly enlargement: boolean;
  /** Applied by the pipeline (resize fit). Must be a Sharp fit name. */
  readonly resizeFit: string;
}

export const PIPELINE_BEHAVIOUR: PipelineBehaviour = Object.freeze({
  colourSpace: "srgb",
  autoOrient: true,
  metadata: "none",
  enlargement: false,
  resizeFit: "fill",
});