import { ColorFamily } from "@prisma/client";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { parseMetadataCsv, slugify } from "@/lib/pipeline/csv";
import {
  extractDominantColor,
  mapRgbToColorFamily,
  rgbToHex,
} from "@/lib/pipeline/color";
import { createWatermarkedPreview } from "@/lib/pipeline/watermark";

describe("Pipeline colour extraction and family mapping", () => {
  it("maps representative RGB pigments to all 11 colour families", () => {
    expect(mapRgbToColorFamily(190, 32, 32)).toBe(ColorFamily.RED);
    expect(mapRgbToColorFamily(235, 110, 28)).toBe(ColorFamily.ORANGE);
    expect(mapRgbToColorFamily(232, 200, 45)).toBe(ColorFamily.YELLOW);
    expect(mapRgbToColorFamily(42, 130, 76)).toBe(ColorFamily.GREEN);
    expect(mapRgbToColorFamily(36, 86, 178)).toBe(ColorFamily.BLUE);
    expect(mapRgbToColorFamily(120, 62, 175)).toBe(ColorFamily.PURPLE);
    expect(mapRgbToColorFamily(218, 112, 152)).toBe(ColorFamily.PINK);
    expect(mapRgbToColorFamily(120, 74, 42)).toBe(ColorFamily.BROWN);
    expect(mapRgbToColorFamily(18, 20, 24)).toBe(ColorFamily.BLACK);
    expect(mapRgbToColorFamily(240, 238, 234)).toBe(ColorFamily.WHITE);
    expect(mapRgbToColorFamily(126, 130, 136)).toBe(ColorFamily.GREY);
  });

  it("extracts dominant colour from an image buffer with sharp and creates a WebP preview", async () => {
    const samplePng = await sharp({
      create: {
        width: 240,
        height: 160,
        channels: 3,
        background: { r: 30, g: 75, b: 155 },
      },
    })
      .png()
      .toBuffer();

    const dominant = await extractDominantColor(samplePng);
    expect(dominant.colorFamily).toBe(ColorFamily.BLUE);
    expect(dominant.hex).toBe(rgbToHex(30, 75, 155));

    const previewWebp = await createWatermarkedPreview(samplePng);
    const meta = await sharp(previewWebp).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(240);
  });
});

describe("Metadata CSV parsing", () => {
  it("parses quoted fields, tags, and validates tier_required", () => {
    const csv = [
      "filename,title,category,tags,tier_required,description",
      'amber.png,"Amber Ridge, First Light",Atmospheric Landscapes,"impasto; golden-hour; alpine",free,"Warm ochre brushstrokes"',
      'tide.jpg,Ultramarine Tide,Coastal & Maritime,"ocean, ultramarine",pro,',
    ].join("\n");

    const rows = parseMetadataCsv(csv);
    expect(rows).toHaveLength(2);
    expect(rows[0].title).toBe("Amber Ridge, First Light");
    expect(rows[0].tier_required).toBe("FREE");
    expect(rows[1].tier_required).toBe("PRO");
    expect(slugify(rows[0].title)).toBe("amber-ridge-first-light");
  });
});
