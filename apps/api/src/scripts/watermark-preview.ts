import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {
  API_PACKAGE_ROOT,
  applySharpRuntimeSettings,
  createTextWatermarkRenderer,
  defaultImageProcessingConfig,
  resolveImageProcessingConfig,
} from "../modules/image-processing/index.js";

/**
 * Writes watermark preview images to storage/temporary/watermark-preview/ so
 * the owner can judge the watermark before the defaults are final.
 *
 *   pnpm --filter @coconaesh/api exec tsx src/scripts/watermark-preview.ts
 *   pnpm --filter @coconaesh/api exec tsx src/scripts/watermark-preview.ts /absolute/path/to/photo.jpg
 *
 * The photograph, if given, is only read. The previews are lossless PNGs, so
 * they look slightly better than the final WebP and AVIF files.
 *
 * Development tool only. The backgrounds are generated placeholders.
 */

const CANDIDATES = [
  {
    id: "italic",
    fontFamily: "Fraunces 72pt",
    fontFile: "assets/fonts/Fraunces_72pt-Italic.ttf",
  },
  {
    id: "semibold-italic",
    fontFamily: "Fraunces 72pt SemiBold",
    fontFile: "assets/fonts/Fraunces_72pt-SemiBoldItalic.ttf",
  },
] as const;

const BACKGROUNDS = [
  { id: "light", colour: "#d9d4cc" },
  { id: "mid", colour: "#808080" },
  { id: "dark", colour: "#232323" },
] as const;

const LONG_EDGES = [480, 1600] as const;

async function main(): Promise<void> {
  const photoArgument = process.argv[2];
  applySharpRuntimeSettings(defaultImageProcessingConfig.runtime);

  const outputDir = path.resolve(API_PACKAGE_ROOT, "../../storage/temporary/watermark-preview");
  await mkdir(outputDir, { recursive: true });

  const renderers = CANDIDATES.map((candidate) => ({
    candidate,
    renderer: createTextWatermarkRenderer(
      resolveImageProcessingConfig({
        watermark: { fontFamily: candidate.fontFamily, fontFile: candidate.fontFile },
      }).watermark,
    ),
  }));

  const report: Record<string, string | number>[] = [];

  for (const { candidate, renderer } of renderers) {
    for (const longEdge of LONG_EDGES) {
      const width = longEdge;
      const height = Math.round((longEdge * 2) / 3);

      for (const background of BACKGROUNDS) {
        const base = await sharp({
          create: { width, height, channels: 3, background: background.colour },
        })
          .png()
          .toBuffer();
        const overlay = await renderer.render({ width, height });
        const file = `${candidate.id}-${background.id}-${longEdge}.png`;
        await sharp(base)
          .composite([{ input: overlay.input, left: overlay.left, top: overlay.top }])
          .png()
          .toFile(path.join(outputDir, file));
        report.push({ file, output: `${width}x${height}`, left: overlay.left, top: overlay.top });
      }
    }
  }

  if (photoArgument) {
    const source = await readFile(path.resolve(photoArgument));
    for (const { candidate, renderer } of renderers) {
      for (const longEdge of LONG_EDGES) {
        const { data, info } = await sharp(source, { failOn: "truncated" })
          .autoOrient()
          .resize({ width: longEdge, height: longEdge, fit: "inside", withoutEnlargement: true })
          .toColourspace("srgb")
          .png()
          .toBuffer({ resolveWithObject: true });
        const overlay = await renderer.render({ width: info.width, height: info.height });
        const file = `photo-${candidate.id}-${longEdge}.png`;
        await sharp(data)
          .composite([{ input: overlay.input, left: overlay.left, top: overlay.top }])
          .png()
          .toFile(path.join(outputDir, file));
        report.push({
          file,
          output: `${info.width}x${info.height}`,
          left: overlay.left,
          top: overlay.top,
        });
      }
    }
  }

  console.table(report);
  console.log(`Previews written to ${outputDir}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});