import sharp from "sharp";
import type { WatermarkRenderer } from "../modules/image-processing/watermark-renderer.js";

/** Recognisable text written into the test image's EXIF, so a test can look for it in the outputs. */
export const SECRET_ARTIST = "SECRET-ARTIST-4f9c1e";
export const SECRET_COPYRIGHT = "SECRET-COPYRIGHT-77ab20";
export const SECRET_CAMERA = "SECRET-CAMERA-9000x";

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export const RED: Rgb = { r: 220, g: 20, b: 20 };
export const BLUE: Rgb = { r: 20, g: 20, b: 220 };
export const GREY: Rgb = { r: 128, g: 128, b: 128 };

export function solidJpeg(width: number, height: number, colour: Rgb = GREY): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: colour } })
    .jpeg({ quality: 90 })
    .toBuffer();
}

/**
 * The left half is one colour and the right half another, stored upright, and
 * the EXIF orientation tag is set. This shows whether the tag is applied.
 */
export async function halvesJpeg(
  width: number,
  height: number,
  left: Rgb,
  right: Rgb,
  orientation = 1,
): Promise<Buffer> {
  const half = Math.floor(width / 2);
  const rightHalf = await sharp({
    create: { width: width - half, height, channels: 3, background: right },
  })
    .png()
    .toBuffer();
  return sharp({ create: { width, height, channels: 3, background: left } })
    .composite([{ input: rightHalf, left: half, top: 0 }])
    .withMetadata({ orientation })
    .jpeg({ quality: 90 })
    .toBuffer();
}

/** A JPEG with real GPS coordinates and identifying EXIF text. */
export function gpsJpeg(width = 3000, height = 2000): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: { r: 120, g: 160, b: 90 } } })
    .jpeg({ quality: 90 })
    .withExif({
      IFD0: {
        Artist: SECRET_ARTIST,
        Copyright: SECRET_COPYRIGHT,
        Make: SECRET_CAMERA,
        Model: SECRET_CAMERA,
      },
      IFD3: {
        GPSLatitudeRef: "N",
        GPSLatitude: "51/1 30/1 3230/100",
        GPSLongitudeRef: "W",
        GPSLongitude: "0/1 7/1 4366/100",
      },
    })
    .toBuffer();
}

/** A JPEG that carries an embedded Display P3 colour profile. */
export function p3Jpeg(width = 800, height = 533): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: { r: 200, g: 60, b: 60 } } })
    .withIccProfile("p3")
    .jpeg({ quality: 90 })
    .toBuffer();
}

/** The colour of one pixel of an encoded image (for example a decoded AVIF or WebP). */
export async function pixelAt(image: Buffer, x: number, y: number): Promise<Rgb> {
  const { data, info } = await sharp(image).raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return { r: data[offset] ?? -1, g: data[offset + 1] ?? -1, b: data[offset + 2] ?? -1 };
}

export const isRed = (p: Rgb): boolean => p.r > 170 && p.g < 100 && p.b < 100;
export const isBlue = (p: Rgb): boolean => p.b > 170 && p.r < 100 && p.g < 100;
export const isMagenta = (p: Rgb): boolean => p.r > 170 && p.b > 170 && p.g < 100;

/** Stand-in watermark: a magenta square in the bottom-right corner, a fifth of the short side. */
export const markerRenderer: WatermarkRenderer = {
  profile: "test-marker",
  async render({ width, height }) {
    const size = Math.max(8, Math.round(Math.min(width, height) * 0.2));
    const input = await sharp({
      create: { width: size, height: size, channels: 4, background: { r: 255, g: 0, b: 255, alpha: 1 } },
    })
      .png()
      .toBuffer();
    return { input, left: width - size, top: height - size };
  },
};

/** Stand-in watermark that draws nothing visible. */
export const transparentRenderer: WatermarkRenderer = {
  profile: "test-transparent",
  async render() {
    const input = await sharp({
      create: { width: 1, height: 1, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();
    return { input, left: 0, top: 0 };
  },
};