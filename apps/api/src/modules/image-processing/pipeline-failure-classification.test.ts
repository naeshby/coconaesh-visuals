import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import { classifyProcessingFailure } from "../photo-processing/processing-failures.js";
import {
  processImage,
  type ProcessedDerivative,
  type ProcessedImage,
} from "./image-pipeline.js";
import { resolveImageProcessingConfig } from "./image-processing.config.js";
import { ImageProcessingError } from "./image-processing.errors.js";
import type { WatermarkOverlay, WatermarkRenderer } from "./watermark-renderer.js";

/**
 * How the pipeline classifies failures:
 *  - the original cannot be fully decoded  -> DECODE_FAILED (permanent), thrown
 *    by processImage itself, before any derivative work starts;
 *  - watermark rendering or encoding fails -> DERIVATIVE_FAILED (retryable),
 *    thrown while the derivatives are produced;
 *  - an error that already has an ImageProcessingError code keeps it.
 */

const config = resolveImageProcessingConfig();

let intact: Buffer;
let overlayPng: Buffer;

beforeAll(async () => {
  const width = 2000;
  const height = 1500;
  // Random pixels, so truncation always cuts through real image data.
  intact = await sharp(randomBytes(width * height * 3), { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 60 })
    .toBuffer();
  overlayPng = await sharp({
    create: { width: 10, height: 10, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .png()
    .toBuffer();
});

interface CountingRenderer extends WatermarkRenderer {
  readonly calls: () => number;
}

/** A renderer double. `behave` runs on every call and may throw; the call number starts at 1. */
function renderer(behave?: (call: number) => void): CountingRenderer {
  let calls = 0;
  return {
    profile: "test-profile",
    calls: () => calls,
    async render(): Promise<WatermarkOverlay> {
      calls += 1;
      behave?.(calls);
      return { input: overlayPng, left: 0, top: 0 };
    },
  };
}

async function drain(result: ProcessedImage): Promise<ProcessedDerivative[]> {
  const out: ProcessedDerivative[] = [];
  for await (const derivative of result.derivatives) out.push(derivative);
  return out;
}

/** Awaits a promise that must fail, and returns what it failed with. */
async function failureOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected the operation to fail, but it succeeded.");
}

describe("source decode failures", () => {
  it("rejects a truncated original from processImage itself, before any derivative work", async () => {
    const watermark = renderer();
    const truncated = intact.subarray(0, Math.floor(intact.length * 0.5));

    const error = await failureOf(processImage(truncated, { config, watermark }));

    expect(error).toBeInstanceOf(ImageProcessingError);
    expect(error).toMatchObject({ code: "DECODE_FAILED" });
    expect(watermark.calls()).toBe(0);
  });

  it("rejects an original whose end marker is missing", async () => {
    const watermark = renderer();
    const cutOff = intact.subarray(0, intact.length - 2);

    const error = await failureOf(processImage(cutOff, { config, watermark }));

    expect(error).toMatchObject({ code: "DECODE_FAILED" });
    expect(watermark.calls()).toBe(0);
  });

  it("classifies a decode failure as permanent, with a message that is safe to store", async () => {
    const truncated = intact.subarray(0, Math.floor(intact.length * 0.5));

    const error = await failureOf(processImage(truncated, { config, watermark: renderer() }));
    const classified = classifyProcessingFailure(error);

    expect(classified.code).toBe("DECODE_FAILED");
    expect(classified.kind).toBe("permanent");
    expect(classified.message).not.toMatch(/jpeg|vips|\//i);
  });
});

describe("derivative failures", () => {
  it("accepts an intact original, then reports a watermark failure as DERIVATIVE_FAILED", async () => {
    const watermark = renderer(() => {
      throw new Error("boom");
    });

    const result = await processImage(intact, { config, watermark });
    const error = await failureOf(drain(result));

    expect(error).toBeInstanceOf(ImageProcessingError);
    expect(error).toMatchObject({ code: "DERIVATIVE_FAILED" });
  });

  it("classifies it as retryable, hides the raw message and keeps the cause", async () => {
    const watermark = renderer(() => {
      throw new Error("boom at /secret/path/photo.jpg");
    });

    const result = await processImage(intact, { config, watermark });
    const error = await failureOf(drain(result));
    const classified = classifyProcessingFailure(error);

    expect(classified.code).toBe("DERIVATIVE_FAILED");
    expect(classified.kind).toBe("retryable");
    expect(classified.message).not.toContain("secret");
    expect(classified.message).not.toContain("boom");
    expect((error as ImageProcessingError).cause).toBeInstanceOf(Error);
  });

  it("delivers the derivatives made before a later watermark failure", async () => {
    const watermark = renderer((call) => {
      if (call === 2) throw new Error("second render fails");
    });
    const result = await processImage(intact, { config, watermark });
    const delivered: ProcessedDerivative[] = [];

    const error = await failureOf(
      (async () => {
        for await (const derivative of result.derivatives) delivered.push(derivative);
      })(),
    );

    expect(error).toMatchObject({ code: "DERIVATIVE_FAILED" });
    expect(delivered).toHaveLength(1);
    expect(watermark.calls()).toBe(2);
  });

  it("reports an encoder failure as DERIVATIVE_FAILED", async () => {
    // An AVIF effort outside Sharp's accepted range makes the encoder setup throw.
    const brokenConfig = {
      ...config,
      encoding: { ...config.encoding, avif: { ...config.encoding.avif, effort: 99 } },
    };

    const result = await processImage(intact, { config: brokenConfig, watermark: renderer() });
    const error = await failureOf(drain(result));

    expect(error).toMatchObject({ code: "DERIVATIVE_FAILED" });
  });

  it("keeps the code of an ImageProcessingError thrown by the watermark renderer", async () => {
    const watermark = renderer(() => {
      throw new ImageProcessingError("UNWATERMARKED_DERIVATIVE", "Renderer refused.");
    });

    const result = await processImage(intact, { config, watermark });
    const error = await failureOf(drain(result));

    expect(error).toMatchObject({ code: "UNWATERMARKED_DERIVATIVE" });
  });
});