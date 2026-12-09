import { createHash } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { parseExifTags } from "../../test/exif.js";
import {
  BLUE,
  RED,
  SECRET_ARTIST,
  SECRET_CAMERA,
  SECRET_COPYRIGHT,
  gpsJpeg,
  halvesJpeg,
  markerRenderer,
  p3Jpeg,
  transparentRenderer,
} from "../../test/image-fixtures.js";
import { processImage, type ProcessedDerivative, type ProcessedImage } from "./image-pipeline.js";
import { resolveImageProcessingConfig } from "./image-processing.config.js";

vi.setConfig({ testTimeout: 60_000 });

const config = resolveImageProcessingConfig();

async function collect(result: ProcessedImage): Promise<ProcessedDerivative[]> {
  const outputs: ProcessedDerivative[] = [];
  for await (const output of result.derivatives) outputs.push(output);
  return outputs;
}

/** Text that appears in a file only if metadata, or an identifying string, was carried over. */
const FORBIDDEN_TEXT = [
  SECRET_ARTIST,
  SECRET_COPYRIGHT,
  SECRET_CAMERA,
  "Exif",
  "EXIF",
  "ICCP",
  "http://ns.adobe.com/xap",
];

describe("metadata stripping", () => {
  it("the test image really contains GPS coordinates and identifying EXIF text", async () => {
    const metadata = await sharp(await gpsJpeg()).metadata();

    expect(metadata.exif).toBeInstanceOf(Buffer);
    if (!metadata.exif) return;
    const tags = parseExifTags(metadata.exif);
    expect(tags.hasGps).toBe(true);
    // GPSLatitude (2) and GPSLongitude (4) are present.
    expect(tags.gps).toEqual(expect.arrayContaining([0x0002, 0x0004]));
    const text = metadata.exif.toString("latin1");
    expect(text).toContain(SECRET_ARTIST);
    expect(text).toContain(SECRET_COPYRIGHT);
    expect(text).toContain(SECRET_CAMERA);
  });

  it("no output, in any size or format, carries EXIF, GPS, XMP, IPTC or a colour profile", async () => {
    const source = await gpsJpeg();

    const outputs = await collect(await processImage(source, { config, watermark: markerRenderer }));

    expect(outputs).toHaveLength(5);
    for (const output of outputs) {
      const label = `${output.variant}/${output.format}`;
      const metadata = await sharp(output.data).metadata();
      expect(metadata.exif, `${label} exif`).toBeUndefined();
      expect(metadata.icc, `${label} icc`).toBeUndefined();
      expect(metadata.xmp, `${label} xmp`).toBeUndefined();
      expect(metadata.iptc, `${label} iptc`).toBeUndefined();
      expect(metadata.orientation, `${label} orientation`).toBeUndefined();
      for (const text of FORBIDDEN_TEXT) {
        expect(output.data.includes(text), `${label} contains "${text}"`).toBe(false);
      }
    }
  });

  it("applies the orientation and does not keep the orientation tag", async () => {
    const source = await halvesJpeg(300, 200, RED, BLUE, 6);

    const outputs = await collect(
      await processImage(source, { config, watermark: transparentRenderer }),
    );

    for (const output of outputs) {
      const metadata = await sharp(output.data).metadata();
      expect([output.width, output.height]).toEqual([200, 300]);
      expect(metadata.orientation).toBeUndefined();
    }
  });

  it("converts a wide-gamut original to sRGB and leaves no old colour profile", async () => {
    const source = await p3Jpeg();
    expect((await sharp(source).metadata()).icc).toBeDefined();

    const outputs = await collect(
      await processImage(source, { config, watermark: transparentRenderer }),
    );

    for (const output of outputs) {
      const metadata = await sharp(output.data).metadata();
      expect(metadata.icc, `${output.variant}/${output.format}`).toBeUndefined();
    }
  });

  it("leaves the original, GPS included, exactly as it was", async () => {
    const source = await gpsJpeg();
    const before = createHash("sha256").update(source).digest("hex");

    await collect(await processImage(source, { config, watermark: markerRenderer }));

    expect(createHash("sha256").update(source).digest("hex")).toBe(before);
    expect((await sharp(source).metadata()).exif).toBeDefined();
  });
});