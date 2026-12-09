import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { watermarkConfigSchema, type WatermarkConfig } from "./image-processing.config.js";
import { watermarkMetrics, type Dimensions } from "./image-sizing.js";
import { computeWatermarkProfile } from "./watermark-profile.js";
import type { WatermarkOverlay, WatermarkRenderer } from "./watermark-renderer.js";

/**
 * The text watermark renderer.
 *
 * The text is drawn once, large, with Sharp's text input and the configured
 * font file. The visible ink is cropped out, then scaled to the height needed
 * for each output size, and finally combined with its shadow into one
 * transparent PNG.
 *
 * Production note: Sharp draws text through fontconfig. A server image needs a
 * working fontconfig set-up, and the assets folder must be deployed with the
 * build (tsc does not copy fonts).
 */

/**
 * The apps/api folder. Both src/modules/image-processing and
 * dist/modules/image-processing are three levels below it.
 */
export const API_PACKAGE_ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/** The text is drawn at this size (pixels, at 72 dpi) and then scaled to fit. */
const RENDER_SIZE_PX = 160;
const MAX_CACHED_OVERLAYS = 64;

export class WatermarkRenderError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "WatermarkRenderError";
  }
}

interface InkMask {
  /** One byte per pixel: how much of the pixel the text covers. */
  data: Buffer;
  width: number;
  height: number;
}

interface BuiltOverlay {
  input: Buffer;
  width: number;
  height: number;
}

function hexToRgb(hex: string): [number, number, number] {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

function escapeMarkup(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

async function renderInkMask(config: WatermarkConfig, fontPath: string): Promise<InkMask> {
  const spacing =
    config.letterSpacingEm === 0
      ? ""
      : ` letter_spacing="${Math.round(config.letterSpacingEm * RENDER_SIZE_PX * 1024)}"`;
  const markup = `<span foreground="#ffffff"${spacing}>${escapeMarkup(config.text)}</span>`;
  const font = [config.fontFamily, config.fontStyle === "italic" ? "Italic" : "", String(RENDER_SIZE_PX)]
    .filter((part) => part.length > 0)
    .join(" ");

  const { data, info } = await sharp({
    text: { text: markup, font, fontfile: fontPath, dpi: 72, rgba: true },
  })
    .raw()
    .toBuffer({ resolveWithObject: true });

  if (info.channels !== 4) {
    throw new WatermarkRenderError(
      `Expected the rendered text to have 4 channels but it has ${info.channels}.`,
    );
  }

  // Find the box that holds the visible letters.
  let minX = info.width;
  let minY = info.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if ((data[(y * info.width + x) * 4 + 3] ?? 0) > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) {
    throw new WatermarkRenderError("The watermark text drew no visible pixels.");
  }

  const width = maxX - minX + 1;
  const height = maxY - minY + 1;
  const mask = Buffer.alloc(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      mask[y * width + x] = data[((minY + y) * info.width + (minX + x)) * 4 + 3] ?? 0;
    }
  }
  return { data: mask, width, height };
}

/** Scales the mask to the target height and combines the text and its shadow into one PNG. */
async function buildOverlay(
  mask: InkMask,
  textHeight: number,
  config: WatermarkConfig,
): Promise<BuiltOverlay> {
  const textWidth = Math.max(1, Math.round((mask.width * textHeight) / mask.height));
  const offset = shadowOffset(textHeight, config);

  const resized = await sharp(mask.data, {
    raw: { width: mask.width, height: mask.height, channels: 1 },
  })
    .resize({ width: textWidth, height: textHeight, fit: "fill" })
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Sharp may hand back the grey mask as 1 channel or expanded to 3 (identical)
  // channels. Either way the first channel of each pixel is the mask value.
  const stride = resized.info.channels;
  if (
    stride < 1 ||
    resized.info.width !== textWidth ||
    resized.info.height !== textHeight ||
    resized.data.length < textWidth * textHeight * stride
  ) {
    throw new WatermarkRenderError(
      `The scaled text mask has an unexpected shape: ${resized.info.width}x${resized.info.height}, ${stride} channels.`,
    );
  }
  const maskAt = (x: number, y: number): number => resized.data[(y * textWidth + x) * stride] ?? 0;

  const [tr, tg, tb] = hexToRgb(config.colour);
  const [sr, sg, sb] = hexToRgb(config.shadow.colour);
  const width = textWidth + offset;
  const height = textHeight + offset;
  const rgba = Buffer.alloc(width * height * 4);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const textAlpha =
        x < textWidth && y < textHeight ? (maskAt(x, y) / 255) * config.opacity : 0;
      const sx = x - offset;
      const sy = y - offset;
      const shadowAlpha =
        sx >= 0 && sy >= 0 && sx < textWidth && sy < textHeight
          ? (maskAt(sx, sy) / 255) * config.shadow.opacity
          : 0;

      const shadowWeight = shadowAlpha * (1 - textAlpha);
      const alpha = textAlpha + shadowWeight;
      if (alpha <= 0) continue;

      const i = (y * width + x) * 4;
      rgba[i] = Math.round((tr * textAlpha + sr * shadowWeight) / alpha);
      rgba[i + 1] = Math.round((tg * textAlpha + sg * shadowWeight) / alpha);
      rgba[i + 2] = Math.round((tb * textAlpha + sb * shadowWeight) / alpha);
      rgba[i + 3] = Math.round(alpha * 255);
    }
  }

  const input = await sharp(rgba, { raw: { width, height, channels: 4 } }).png().toBuffer();
  return { input, width, height };
}

function shadowOffset(textHeight: number, config: WatermarkConfig): number {
  return config.shadow.offsetRatio > 0
    ? Math.max(1, Math.round(textHeight * config.shadow.offsetRatio))
    : 0;
}

function place(
  position: WatermarkConfig["position"],
  output: Dimensions,
  overlay: { width: number; height: number },
  margin: number,
): { left: number; top: number } {
  const right = output.width - margin - overlay.width;
  const bottom = output.height - margin - overlay.height;
  const centre = Math.round((output.width - overlay.width) / 2);
  switch (position) {
    case "bottom-right":
      return { left: right, top: bottom };
    case "bottom-left":
      return { left: margin, top: bottom };
    case "bottom-center":
      return { left: centre, top: bottom };
    case "top-right":
      return { left: right, top: margin };
    case "top-left":
      return { left: margin, top: margin };
  }
}

export class TextWatermarkRenderer implements WatermarkRenderer {
  readonly profile: string;
  private readonly config: WatermarkConfig;
  private readonly fontPath: string;
  private maskPromise: Promise<InkMask> | undefined;
  private readonly overlays = new Map<number, Promise<BuiltOverlay>>();

  constructor(config: WatermarkConfig) {
    this.config = watermarkConfigSchema.parse(config);
    this.profile = computeWatermarkProfile(this.config);
    this.fontPath = path.resolve(API_PACKAGE_ROOT, this.config.fontFile);
    if (!existsSync(this.fontPath) || !statSync(this.fontPath).isFile()) {
      throw new WatermarkRenderError(`The watermark font file was not found: ${this.fontPath}`);
    }
  }

  async render(output: Dimensions): Promise<WatermarkOverlay> {
    const mask = await this.getMask();
    const { textHeightPx, marginPx } = watermarkMetrics(output, this.config);

    // Shrink the text if it would not fit inside the margins of a very small image.
    const aspect = mask.width / mask.height;
    const availableWidth = Math.max(1, output.width - 2 * marginPx);
    const availableHeight = Math.max(1, output.height - 2 * marginPx);
    const size = (height: number) => ({
      width: Math.max(1, Math.round(aspect * height)) + shadowOffset(height, this.config),
      height: height + shadowOffset(height, this.config),
    });

    let textHeight = textHeightPx;
    let fitted = size(textHeight);
    if (fitted.width > availableWidth || fitted.height > availableHeight) {
      const factor = Math.min(availableWidth / fitted.width, availableHeight / fitted.height);
      textHeight = Math.max(1, Math.floor(textHeight * factor));
      fitted = size(textHeight);
      while (
        textHeight > 1 &&
        (fitted.width > availableWidth || fitted.height > availableHeight)
      ) {
        textHeight -= 1;
        fitted = size(textHeight);
      }
    }

    const overlay = await this.getOverlay(mask, textHeight);
    const where = place(this.config.position, output, overlay, marginPx);
    return {
      input: overlay.input,
      left: Math.max(0, Math.min(where.left, output.width - overlay.width)),
      top: Math.max(0, Math.min(where.top, output.height - overlay.height)),
    };
  }

  private getMask(): Promise<InkMask> {
    if (!this.maskPromise) {
      this.maskPromise = renderInkMask(this.config, this.fontPath).catch((error: unknown) => {
        this.maskPromise = undefined;
        if (error instanceof WatermarkRenderError) throw error;
        throw new WatermarkRenderError("The watermark text could not be rendered.", {
          cause: error,
        });
      });
    }
    return this.maskPromise;
  }

  private getOverlay(mask: InkMask, textHeight: number): Promise<BuiltOverlay> {
    const cached = this.overlays.get(textHeight);
    if (cached) return cached;
    if (this.overlays.size >= MAX_CACHED_OVERLAYS) this.overlays.clear();
    const built = buildOverlay(mask, textHeight, this.config).catch((error: unknown) => {
      this.overlays.delete(textHeight);
      throw error;
    });
    this.overlays.set(textHeight, built);
    return built;
  }
}

/** Creates the text watermark renderer. Throws at once if the font file is missing. */
export function createTextWatermarkRenderer(config: WatermarkConfig): WatermarkRenderer {
  return new TextWatermarkRenderer(config);
}