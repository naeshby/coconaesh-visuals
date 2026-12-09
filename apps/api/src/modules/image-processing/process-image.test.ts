import { createHash } from "node:crypto";
import * as fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  BLUE,
  RED,
  gpsJpeg,
  halvesJpeg,
  isBlue,
  isMagenta,
  isRed,
  markerRenderer,
  p3Jpeg,
  pixelAt,
  solidJpeg,
  transparentRenderer,
} from "../../test/image-fixtures.js";
import {
  processImage,
  type ProcessedDerivative,
  type ProcessedImage,
} from "./image-pipeline.js";
import { resolveImageProcessingConfig } from "./image-processing.config.js";
import { applySharpRuntimeSettings } from "./sharp-runtime.js";
import type { WatermarkRenderer } from "./watermark-renderer.js";

vi.setConfig({ testTimeout: 60_000 });

const config = resolveImageProcessingConfig();

beforeAll(() => {
  applySharpRuntimeSettings(config.runtime);
});

async function collect(result: ProcessedImage): Promise<ProcessedDerivative[]> {
  const outputs: ProcessedDerivative[] = [];
  for await (const output of result.derivatives) outputs.push(output);
  return outputs;
}

const sha256 = (data: Buffer) => createHash("sha256").update(data).digest("hex");

describe("processImage", () => {
  it("reports the displayed size, the stored size and the orientation", async () => {
    const source = await halvesJpeg(300, 200, RED, BLUE, 6);

    const { facts } = await processImage(source, { config, watermark: transparentRenderer });

    expect(facts).toMatchObject({
      format: "jpeg",
      storedWidth: 300,
      storedHeight: 200,
      orientation: 6,
      width: 200,
      height: 300,
      sizeBytes: source.length,
    });
  });

  it("produces the five approved files, in order, at the planned sizes", async () => {
    const source = await solidJpeg(3000, 2000);

    const outputs = await collect(
      await processImage(source, { config, watermark: transparentRenderer }),
    );

    expect(outputs.map((o) => [o.variant, o.format, o.width, o.height])).toEqual([
      ["WATERMARKED_THUMBNAIL", "AVIF", 480, 320],
      ["WATERMARKED_THUMBNAIL", "WEBP", 480, 320],
      ["WATERMARKED_DISPLAY", "AVIF", 1600, 1067],
      ["WATERMARKED_DISPLAY", "WEBP", 1600, 1067],
      ["WATERMARKED_LARGE", "WEBP", 2560, 1707],
    ]);
    for (const output of outputs) {
      expect(output.sizeBytes).toBe(output.data.length);
      expect(output.watermarkProfile).toBe("test-transparent");
    }
  });

  it("never enlarges a small image", async () => {
    const source = await solidJpeg(300, 200);

    const outputs = await collect(
      await processImage(source, { config, watermark: transparentRenderer }),
    );

    expect(outputs).toHaveLength(5);
    for (const output of outputs) {
      expect([output.width, output.height]).toEqual([300, 200]);
    }
  });

  it("writes real AVIF and WebP files", async () => {
    const source = await solidJpeg(1000, 700);

    const outputs = await collect(
      await processImage(source, { config, watermark: transparentRenderer }),
    );

    for (const output of outputs) {
      const metadata = await sharp(output.data).metadata();
      expect(metadata.format, `${output.variant}/${output.format}`).toBe(
        output.format === "AVIF" ? "heif" : "webp",
      );
    }
  });

  it("applies the watermark to every derivative, thumbnails included", async () => {
    const source = await solidJpeg(3000, 2000);

    const outputs = await collect(await processImage(source, { config, watermark: markerRenderer }));

    expect(outputs).toHaveLength(5);
    for (const output of outputs) {
      const size = Math.max(8, Math.round(Math.min(output.width, output.height) * 0.2));
      const pixel = await pixelAt(
        output.data,
        output.width - Math.round(size / 2),
        output.height - Math.round(size / 2),
      );
      expect(isMagenta(pixel), `${output.variant}/${output.format} ${JSON.stringify(pixel)}`).toBe(true);
    }
  });

  it("makes one derivative at a time, only when asked for", async () => {
    const source = await solidJpeg(3000, 2000);
    let renders = 0;
    const counting: WatermarkRenderer = {
      profile: "counting",
      render: (dimensions) => {
        renders += 1;
        return transparentRenderer.render(dimensions);
      },
    };

    const result = await processImage(source, { config, watermark: counting });
    expect(renders).toBe(0);

    await result.derivatives.next();
    expect(renders).toBe(1);

    await result.derivatives.next();
    expect(renders).toBe(2);

    await result.derivatives.return(undefined);
  });

  it.each([
    { orientation: 1, width: 300, height: 200, red: { x: 75, y: 100 }, blue: { x: 225, y: 100 } },
    { orientation: 3, width: 300, height: 200, red: { x: 225, y: 100 }, blue: { x: 75, y: 100 } },
    { orientation: 6, width: 200, height: 300, red: { x: 100, y: 50 }, blue: { x: 100, y: 250 } },
    { orientation: 8, width: 200, height: 300, red: { x: 100, y: 250 }, blue: { x: 100, y: 50 } },
  ])(
    "applies EXIF orientation $orientation before resizing",
    async ({ orientation, width, height, red, blue }) => {
      const source = await halvesJpeg(300, 200, RED, BLUE, orientation);

      const result = await processImage(source, { config, watermark: transparentRenderer });
      const first = (await result.derivatives.next()).value;
      await result.derivatives.return(undefined);

      expect(result.facts).toMatchObject({ width, height });
      expect(first).toBeDefined();
      if (!first) return;
      expect([first.width, first.height]).toEqual([width, height]);
      expect(isRed(await pixelAt(first.data, red.x, red.y))).toBe(true);
      expect(isBlue(await pixelAt(first.data, blue.x, blue.y))).toBe(true);
    },
  );

  it("never changes the original, on disk or in memory", async () => {
    const folder = await fsp.mkdtemp(path.join(os.tmpdir(), "coconaesh-original-"));
    try {
      const file = path.join(folder, "original.jpg");
      await fsp.writeFile(file, await gpsJpeg(1200, 800));
      const before = {
        fileHash: sha256(await fsp.readFile(file)),
        modified: (await fsp.stat(file)).mtimeMs,
      };
      const source = await fsp.readFile(file);
      const bufferHash = sha256(source);

      await collect(await processImage(source, { config, watermark: markerRenderer }));

      expect(sha256(source)).toBe(bufferHash);
      expect(sha256(await fsp.readFile(file))).toBe(before.fileHash);
      expect((await fsp.stat(file)).mtimeMs).toBe(before.modified);
    } finally {
      await fsp.rm(folder, { recursive: true, force: true });
    }
  });

  it("rejects an empty file", async () => {
    await expect(
      processImage(Buffer.alloc(0), { config, watermark: transparentRenderer }),
    ).rejects.toMatchObject({ code: "EMPTY_INPUT" });
  });

  it("rejects a file that is not a JPEG, whatever it is called", async () => {
    const png = await sharp({ create: { width: 100, height: 100, channels: 3, background: RED } })
      .png()
      .toBuffer();

    await expect(
      processImage(png, { config, watermark: transparentRenderer }),
    ).rejects.toMatchObject({ code: "UNSUPPORTED_FORMAT" });
  });

  it("rejects an image that is too small", async () => {
    await expect(
      processImage(await solidJpeg(8, 8), { config, watermark: transparentRenderer }),
    ).rejects.toMatchObject({ code: "DIMENSIONS_TOO_SMALL" });
  });

  it("rejects an image with too many pixels", async () => {
    const strict = resolveImageProcessingConfig({ limits: { maxPixels: 1000 } });

    await expect(
      processImage(await solidJpeg(300, 200), { config: strict, watermark: transparentRenderer }),
    ).rejects.toMatchObject({ code: "TOO_MANY_PIXELS" });
  });

  it("rejects a file over the size limit", async () => {
    const strict = resolveImageProcessingConfig({ limits: { maxInputBytes: 100 } });

    await expect(
      processImage(await solidJpeg(300, 200), { config: strict, watermark: transparentRenderer }),
    ).rejects.toMatchObject({ code: "INPUT_TOO_LARGE" });
  });

  it("rejects a file that starts like a JPEG but is not one", async () => {
    const garbage = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(500, 0x41)]);

    await expect(
      processImage(garbage, { config, watermark: transparentRenderer }),
    ).rejects.toMatchObject({ code: "DECODE_FAILED" });
  });

  it("rejects a truncated JPEG", async () => {
    const complete = await halvesJpeg(2000, 1500, RED, BLUE);
    const truncated = complete.subarray(0, Math.floor(complete.length * 0.5));

    await expect(
      (async () => {
        const result = await processImage(truncated, { config, watermark: transparentRenderer });
        await collect(result);
      })(),
    ).rejects.toMatchObject({ code: "DECODE_FAILED" });
  });

  it("refuses a configuration that contains an unwatermarked derivative", async () => {
    const unsafe = {
      ...config,
      publicDerivatives: [{ variant: "DISPLAY", format: "WEBP", longEdge: 1600 }],
    } as never;

    await expect(
      processImage(await solidJpeg(1000, 700), { config: unsafe, watermark: markerRenderer }),
    ).rejects.toMatchObject({ code: "UNWATERMARKED_DERIVATIVE" });
  });

  it("reports whether the original carried a colour profile", async () => {
    const withProfile = await processImage(await p3Jpeg(), { config, watermark: transparentRenderer });
    const without = await processImage(await solidJpeg(800, 533), { config, watermark: transparentRenderer });

    expect(withProfile.facts.hadIccProfile).toBe(true);
    expect(without.facts.hadIccProfile).toBe(false);
    await withProfile.derivatives.return(undefined);
    await without.derivatives.return(undefined);
  });
});

afterAll(() => {
  // Nothing to clean up: all fixtures are generated in memory or in a temporary folder removed above.
});