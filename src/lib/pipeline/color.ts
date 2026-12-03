import { ColorFamily } from "@prisma/client";
import sharp from "sharp";

export interface DominantColorResult {
  hex: string;
  colorFamily: ColorFamily;
  rgb: { r: number; g: number; b: number };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((c) => c.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

export function rgbToHsl(
  r: number,
  g: number,
  b: number
): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l: l * 100 };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

  let h = 0;
  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    default:
      h = (rn - gn) / d + 4;
      break;
  }

  h *= 60;
  return { h, s: s * 100, l: l * 100 };
}

export function mapRgbToColorFamily(
  r: number,
  g: number,
  b: number
): ColorFamily {
  const { h, s, l } = rgbToHsl(r, g, b);

  if (l <= 16) return ColorFamily.BLACK;
  if (l >= 82 && (s <= 35 || l >= 90)) return ColorFamily.WHITE;
  if (s <= 13) return ColorFamily.GREY;

  // Warm dark/muted earth tones map to BROWN
  if (h >= 12 && h <= 46 && l <= 42 && s <= 68) {
    return ColorFamily.BROWN;
  }

  if (h < 15 || h >= 342) return ColorFamily.RED;
  if (h < 42) return ColorFamily.ORANGE;
  if (h < 68) return ColorFamily.YELLOW;
  if (h < 165) return ColorFamily.GREEN;
  if (h < 252) return ColorFamily.BLUE;
  if (h < 298) return ColorFamily.PURPLE;
  return l < 24 ? ColorFamily.PURPLE : ColorFamily.PINK;
}

/**
 * Extracts a visually representative dominant pigment colour from an image
 * using 16-level quantized RGB buckets weighted gently toward chromatic tones
 * so dark frames don't collapse every painting to pure black.
 */
export async function extractDominantColor(
  imageBuffer: Buffer
): Promise<DominantColorResult> {
  const { data, info } = await sharp(imageBuffer)
    .resize(48, 48, { fit: "inside" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const buckets = new Map<
    string,
    { weight: number; rSum: number; gSum: number; bSum: number; count: number }
  >();

  for (let i = 0; i < data.length; i += info.channels) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const { s, l } = rgbToHsl(r, g, b);

    const key = `${r >> 4}:${g >> 4}:${b >> 4}`;
    // Favor chromatic focal pigments over neutral sky/canvas greys
    const chromaBoost = 1 + Math.pow(s / 100, 1.35) * 3.8;
    const extremePenalty = l < 8 || l > 95 ? 0.45 : 1;
    const weight = chromaBoost * extremePenalty;

    const existing = buckets.get(key);
    if (existing) {
      existing.weight += weight;
      existing.rSum += r;
      existing.gSum += g;
      existing.bSum += b;
      existing.count += 1;
    } else {
      buckets.set(key, { weight, rSum: r, gSum: g, bSum: b, count: 1 });
    }
  }

  let best = { weight: -1, rSum: 128, gSum: 128, bSum: 128, count: 1 };
  for (const bucket of buckets.values()) {
    if (bucket.weight > best.weight) {
      best = bucket;
    }
  }

  const r = Math.round(best.rSum / best.count);
  const g = Math.round(best.gSum / best.count);
  const b = Math.round(best.bSum / best.count);

  return {
    hex: rgbToHex(r, g, b),
    colorFamily: mapRgbToColorFamily(r, g, b),
    rgb: { r, g, b },
  };
}
