import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { processImage, type ProcessedImage } from "./image-pipeline.js";
import { resolveImageProcessingConfig } from "./image-processing.config.js";
import { PIPELINE_BEHAVIOUR, type PipelineBehaviour } from "./pipeline-version.js";
import type { WatermarkOverlay, WatermarkRenderer } from "./watermark-renderer.js";

/**
 * The pipeline reads PIPELINE_BEHAVIOUR. It refuses behaviours it cannot honour
 * and applies the ones it can, so the processing profile never claims something
 * the code does not do.
 */

const config = resolveImageProcessingConfig();

let intact: Buffer;
let overlayPng: Buffer;

beforeAll(async () => {
  const width = 2000;
  const height = 1500;
  intact = await sharp(randomBytes(width * height * 3), { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 60 })
    .toBuffer();
  overlayPng = await sharp({
    create: { width: 10, height: 10, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .png()
    .toBuffer();
});

afterEach(() => {
  vi.restoreAllMocks();
});

function renderer(): WatermarkRenderer & { calls: () => number } {
  let calls = 0;
  return {
    profile: "test-profile",
    calls: () => calls,
    async render(): Promise<WatermarkOverlay> {
      calls += 1;
      return { input: overlayPng, left: 0, top: 0 };
    },
  };
}

/** Makes the first derivative only, then stops, so the test stays fast. */
async function makeFirstDerivative(result: ProcessedImage): Promise<void> {
  await result.derivatives.next();
  await result.derivatives.return(undefined);
}

async function failureOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected the operation to fail, but it succeeded.");
}

describe("pipeline behaviour", () => {
  it("accepts the default behaviour", async () => {
    const result = await processImage(intact, { config, watermark: renderer() });

    expect(result.facts.width).toBe(2000);
  });

  const unsupported: Array<[string, PipelineBehaviour]> = [
    ["a colour space other than sRGB", { ...PIPELINE_BEHAVIOUR, colourSpace: "b-w" }],
    ["a misspelt colour space", { ...PIPELINE_BEHAVIOUR, colourSpace: "srbg" }],
    ["auto-orientation switched off", { ...PIPELINE_BEHAVIOUR, autoOrient: false }],
    ["metadata kept", { ...PIPELINE_BEHAVIOUR, metadata: "keep" }],
    ["enlargement allowed", { ...PIPELINE_BEHAVIOUR, enlargement: true }],
    ["an unknown resize fit", { ...PIPELINE_BEHAVIOUR, resizeFit: "stretch" }],
  ];

  it.each(unsupported)("refuses %s, before any work starts", async (_name, behaviour) => {
    const watermark = renderer();

    const error = await failureOf(processImage(intact, { config, watermark, behaviour }));

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/Unsupported pipeline behaviour/);
    expect(watermark.calls()).toBe(0);
  });

  it("converts every derivative to the colour space from the behaviour", async () => {
    const spy = vi.spyOn(sharp.prototype, "toColourspace");

    const result = await processImage(intact, { config, watermark: renderer() });
    await makeFirstDerivative(result);

    expect(spy).toHaveBeenCalledWith(PIPELINE_BEHAVIOUR.colourSpace);
    expect(PIPELINE_BEHAVIOUR.colourSpace).toBe("srgb");
  });
});