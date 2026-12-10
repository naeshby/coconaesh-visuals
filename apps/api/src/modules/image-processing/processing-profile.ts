import { createHash } from "node:crypto";
import {
  isWatermarkedVariant,
  type DerivativeSpec,
  type ImageProcessingConfig,
} from "./image-processing.config.js";
import { PIPELINE_BEHAVIOUR, PIPELINE_VERSION, type PipelineBehaviour } from "./pipeline-version.js";
import { stableStringify } from "./watermark-profile.js";

/** "pp1-" followed by 128 bits of SHA-256, as 32 hex characters. */
export const PROCESSING_PROFILE_PATTERN = /^pp1-[0-9a-f]{32}$/;

export interface ProfileOptions {
  /** Defaults to PIPELINE_VERSION. Overridable so tests can prove the profile depends on it. */
  pipelineVersion?: number;
  /** Defaults to PIPELINE_BEHAVIOUR. */
  behaviour?: PipelineBehaviour;
}

/** Only the encoding settings of the derivative's own format are part of its profile. */
function encodingFor(format: DerivativeSpec["format"], encoding: ImageProcessingConfig["encoding"]) {
  switch (format) {
    case "AVIF":
      return { quality: encoding.avif.quality, effort: encoding.avif.effort };
    case "WEBP":
      return { quality: encoding.webp.quality, effort: encoding.webp.effort };
    case "JPEG":
      // progressive and mozjpeg are fixed in the pipeline, so they are recorded here.
      return { quality: encoding.jpeg.quality, progressive: true, mozjpeg: true };
  }
}

/**
 * A deterministic identifier for everything that decides how one derivative is
 * made. Two derivatives with the same profile were made with the same
 * settings. Sharp and libvips versions are not included (see pipeline-version.ts).
 */
export function computeProcessingProfile(
  spec: DerivativeSpec,
  config: Pick<ImageProcessingConfig, "encoding" | "watermark">,
  options: ProfileOptions = {},
): string {
  const payload = {
    pipelineVersion: options.pipelineVersion ?? PIPELINE_VERSION,
    variant: spec.variant,
    format: spec.format,
    longEdge: spec.longEdge,
    encoding: encodingFor(spec.format, config.encoding),
    behaviour: options.behaviour ?? PIPELINE_BEHAVIOUR,
    watermark: isWatermarkedVariant(spec.variant) ? config.watermark : null,
  };
  const digest = createHash("sha256").update(stableStringify(payload)).digest("hex");
  return `pp1-${digest.slice(0, 32)}`;
}