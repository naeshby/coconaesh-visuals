import sharp from "sharp";
import { resolveImageProcessingConfig } from "../modules/image-processing/image-processing.config.js";
import { applySharpRuntimeSettings } from "../modules/image-processing/sharp-runtime.js";

/**
 * Confirms that Sharp loads on this machine and can write JPEG, WebP and AVIF,
 * using a tiny generated image. No photographs are read.
 *
 *   pnpm --filter @coconaesh/api exec tsx src/scripts/sharp-check.ts
 */
const config = resolveImageProcessingConfig();
const { threads } = applySharpRuntimeSettings(config.runtime);

console.log(`Node ${process.version}`);
console.log("sharp and libvips versions:", JSON.stringify(sharp.versions));
console.log(`libvips threads: ${threads}`);

const testImage = () =>
  sharp({ create: { width: 64, height: 64, channels: 3, background: "#888888" } });

const encoders = [
  ["jpeg", () => testImage().jpeg({ quality: config.encoding.jpeg.quality }).toBuffer()],
  [
    "webp",
    () =>
      testImage()
        .webp({ quality: config.encoding.webp.quality, effort: config.encoding.webp.effort })
        .toBuffer(),
  ],
  [
    "avif",
    () =>
      testImage()
        .avif({ quality: config.encoding.avif.quality, effort: config.encoding.avif.effort })
        .toBuffer(),
  ],
] as const;

let failed = false;
for (const [name, encode] of encoders) {
  try {
    const output = await encode();
    console.log(`  ✓ ${name.padEnd(5)} encoded a 64x64 test image (${output.length} bytes)`);
  } catch (error) {
    failed = true;
    console.error(`  ✗ ${name.padEnd(5)} failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

console.log(failed ? "Some encoders are not available." : "All required encoders work.");
process.exit(failed ? 1 : 0);