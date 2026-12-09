import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { processImage } from "./image-pipeline.js";
import {
  resolveImageProcessingConfig,
  type ImageProcessingConfigOverrides,
  type WatermarkConfig,
} from "./image-processing.config.js";
import {
  createTextWatermarkRenderer,
  WatermarkRenderError,
} from "./text-watermark-renderer.js";
import { computeWatermarkProfile } from "./watermark-profile.js";

const ITALIC = {
  fontFamily: "Fraunces 72pt",
  fontFile: "assets/fonts/Fraunces_72pt-Italic.ttf",
} as const;
const SEMIBOLD_ITALIC = {
  fontFamily: "Fraunces 72pt SemiBold",
  fontFile: "assets/fonts/Fraunces_72pt-SemiBoldItalic.ttf",
} as const;

function watermarkConfig(
  overrides: NonNullable<ImageProcessingConfigOverrides["watermark"]> = {},
): WatermarkConfig {
  return resolveImageProcessingConfig({ watermark: { ...ITALIC, ...overrides } }).watermark;
}

async function overlaySize(input: Buffer): Promise<{ width: number; height: number }> {
  const meta = await sharp(input).metadata();
  return { width: meta.width ?? 0, height: meta.height ?? 0 };
}

describe("TextWatermarkRenderer: the font", () => {
  it("resolves the configured family to the real font, not a fallback", async () => {
    const real = createTextWatermarkRenderer(watermarkConfig());
    const fallback = createTextWatermarkRenderer(
      watermarkConfig({ fontFamily: "No Such Family Qzx" }),
    );
    const output = { width: 1600, height: 1067 };
    const a = await real.render(output);
    const b = await fallback.render(output);
    expect(a.input.equals(b.input)).toBe(false);
  });

  it("draws different glyphs for the Italic and SemiBold Italic files", async () => {
    const italic = createTextWatermarkRenderer(watermarkConfig());
    const semibold = createTextWatermarkRenderer(watermarkConfig(SEMIBOLD_ITALIC));
    const output = { width: 1600, height: 1067 };
    const a = await italic.render(output);
    const b = await semibold.render(output);
    expect(a.input.equals(b.input)).toBe(false);
  });

  it("fails at creation when the font file is missing", () => {
    expect(() =>
      createTextWatermarkRenderer(watermarkConfig({ fontFile: "assets/fonts/missing.ttf" })),
    ).toThrow(WatermarkRenderError);
  });
});

describe("TextWatermarkRenderer: size and position", () => {
  const sizes = [
    { width: 2560, height: 1707 },
    { width: 1600, height: 1067 },
    { width: 480, height: 320 },
    { width: 320, height: 480 },
    { width: 40, height: 24 },
    { width: 16, height: 16 },
  ];

  it.each(sizes)("keeps the overlay inside a $width x $height output", async (output) => {
    const renderer = createTextWatermarkRenderer(watermarkConfig());
    const overlay = await renderer.render(output);
    const size = await overlaySize(overlay.input);
    expect(size.width).toBeGreaterThan(0);
    expect(overlay.left).toBeGreaterThanOrEqual(0);
    expect(overlay.top).toBeGreaterThanOrEqual(0);
    expect(overlay.left + size.width).toBeLessThanOrEqual(output.width);
    expect(overlay.top + size.height).toBeLessThanOrEqual(output.height);
  });

  it("places the bottom-right overlay one margin from the edges", async () => {
    const config = watermarkConfig();
    const output = { width: 1600, height: 1067 };
    const margin = Math.round(1600 * config.marginRatio);
    const overlay = await createTextWatermarkRenderer(config).render(output);
    const size = await overlaySize(overlay.input);
    expect(overlay.left + size.width).toBe(output.width - margin);
    expect(overlay.top + size.height).toBe(output.height - margin);
  });

  it.each(["bottom-left", "bottom-center", "top-right", "top-left"] as const)(
    "honours the %s position",
    async (position) => {
      const config = watermarkConfig({ position });
      const output = { width: 1600, height: 1067 };
      const margin = Math.round(1600 * config.marginRatio);
      const overlay = await createTextWatermarkRenderer(config).render(output);
      const size = await overlaySize(overlay.input);

      if (position === "bottom-left" || position === "top-left") expect(overlay.left).toBe(margin);
      if (position === "top-right") expect(overlay.left + size.width).toBe(output.width - margin);
      if (position === "bottom-center") {
        expect(Math.abs(overlay.left - (output.width - size.width) / 2)).toBeLessThanOrEqual(1);
      }
      if (position.startsWith("top")) expect(overlay.top).toBe(margin);
      if (position.startsWith("bottom")) {
        expect(overlay.top + size.height).toBe(output.height - margin);
      }
    },
  );

  it("makes the visible text the configured fraction of the long edge, plus the shadow offset", async () => {
    const config = watermarkConfig();
    const textHeight = Math.round(2560 * config.sizeRatio);
    const offset = Math.max(1, Math.round(textHeight * config.shadow.offsetRatio));
    const overlay = await createTextWatermarkRenderer(config).render({ width: 2560, height: 1707 });
    const size = await overlaySize(overlay.input);
    expect(size.height).toBe(textHeight + offset);
  });
});

describe("TextWatermarkRenderer: appearance", () => {
  async function pixels(config: WatermarkConfig) {
    const overlay = await createTextWatermarkRenderer(config).render({ width: 2560, height: 1707 });
    const { data } = await sharp(overlay.input)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return data;
  }

  it("has transparent and clearly visible pixels", async () => {
    const data = await pixels(watermarkConfig());
    let transparent = 0;
    let visible = 0;
    for (let i = 3; i < data.length; i += 4) {
      const alpha = data[i] ?? 0;
      if (alpha === 0) transparent += 1;
      if (alpha > 128) visible += 1;
    }
    expect(transparent).toBeGreaterThan(0);
    expect(visible).toBeGreaterThan(0);
  });

  it("uses the configured text colour at its most opaque point", async () => {
    const data = await pixels(watermarkConfig());
    let bestAlpha = -1;
    let bestIndex = 0;
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3] ?? 0;
      if (alpha > bestAlpha) {
        bestAlpha = alpha;
        bestIndex = i;
      }
    }
    // #f9dbbd, allowing for a little shadow blended underneath
    expect(Math.abs((data[bestIndex] ?? 0) - 0xf9)).toBeLessThanOrEqual(30);
    expect(Math.abs((data[bestIndex + 1] ?? 0) - 0xdb)).toBeLessThanOrEqual(30);
    expect(Math.abs((data[bestIndex + 2] ?? 0) - 0xbd)).toBeLessThanOrEqual(30);
  });

  it("reports the same profile as the configuration hash", () => {
    const config = watermarkConfig();
    expect(createTextWatermarkRenderer(config).profile).toBe(computeWatermarkProfile(config));
    const changed = watermarkConfig({ text: "Another Name" });
    expect(createTextWatermarkRenderer(changed).profile).not.toBe(
      createTextWatermarkRenderer(config).profile,
    );
  });
});

describe("TextWatermarkRenderer in the pipeline", () => {
  it("watermarks only the corner of a real pipeline output", async () => {
    const config = resolveImageProcessingConfig({
      publicDerivatives: [{ variant: "WATERMARKED_THUMBNAIL", format: "WEBP", longEdge: 480 }],
      watermark: { ...ITALIC },
    });
    const source = await sharp({
      create: { width: 800, height: 600, channels: 3, background: "#808080" },
    })
      .jpeg()
      .toBuffer();

    const processed = await processImage(source, {
      config,
      watermark: createTextWatermarkRenderer(config.watermark),
    });
    const results = [];
    for await (const derivative of processed.derivatives) results.push(derivative);

    expect(results).toHaveLength(1);
    const derivative = results[0];
    if (!derivative) throw new Error("No derivative was produced.");
    expect(derivative.watermarkProfile).toBe(computeWatermarkProfile(config.watermark));

    const { data, info } = await sharp(derivative.data)
      .raw()
      .toBuffer({ resolveWithObject: true });
    let topLeftMax = 0;
    let cornerMax = 0;
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        const value = data[(y * info.width + x) * info.channels] ?? 0;
        const difference = Math.abs(value - 128);
        if (x < info.width / 2 && y < info.height / 2) topLeftMax = Math.max(topLeftMax, difference);
        if (x >= info.width / 2 && y >= info.height * 0.75) cornerMax = Math.max(cornerMax, difference);
      }
    }
    expect(topLeftMax).toBeLessThanOrEqual(6);
    expect(cornerMax).toBeGreaterThan(40);
  });
});