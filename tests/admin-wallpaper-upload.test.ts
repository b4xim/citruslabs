import fs from "fs/promises";
import os from "os";
import path from "path";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseWallpaperMultipart } from "@/lib/admin/wallpaper-upload";
import {
  ingestWallpaperAsset,
  validateUploadedWallpaperImage,
  WallpaperAlreadyExistsError,
} from "@/lib/pipeline/ingest";
import { LocalStorageDriver } from "@/lib/storage/local";

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true }))
  );
});

async function makeTempStorage() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "citrus-ingest-"));
  tempDirs.push(dir);
  return new LocalStorageDriver({
    rootDir: dir,
    appUrl: "http://localhost:3000",
    publicBaseUrl: "/api/media",
    signingSecret: "test-signing-secret-1234567890",
    defaultSignedUrlTtlSeconds: 300,
  });
}

describe("Admin wallpaper upload validation & ingestion", () => {
  it("validates image buffers and rejects empty or non-image inputs", async () => {
    await expect(validateUploadedWallpaperImage(Buffer.alloc(0))).rejects.toThrow(
      "empty"
    );
    await expect(
      validateUploadedWallpaperImage(Buffer.from("not an image"))
    ).rejects.toThrow();

    const validPng = await sharp({
      create: {
        width: 120,
        height: 80,
        channels: 3,
        background: { r: 220, g: 110, b: 40 },
      },
    })
      .png()
      .toBuffer();

    const meta = await validateUploadedWallpaperImage(validPng);
    expect(meta.width).toBe(120);
    expect(meta.height).toBe(80);
    expect(meta.format).toBe("png");
  });

  it("parses multipart metadata form fields cleanly", async () => {
    const fd = new FormData();
    fd.append("title", "Amber Canyon Study");
    fd.append("description", "Warm ochre brushstrokes");
    fd.append("categoryName", "Atmospheric Landscapes");
    fd.append("tags", "impasto, warm-ochre; impasto");
    fd.append("tierRequired", "starter");
    fd.append("orientation", "AUTO");
    fd.append("format", "png");
    fd.append("published", "false");

    const parsed = await parseWallpaperMultipart(fd);
    expect(parsed.title).toBe("Amber Canyon Study");
    expect(parsed.categoryName).toBe("Atmospheric Landscapes");
    expect(parsed.tags).toEqual(["impasto", "warm-ochre"]);
    expect(parsed.tierRequired).toBe("STARTER");
    expect(parsed.orientation).toBeUndefined();
    expect(parsed.format).toBe("png");
    expect(parsed.published).toBe(false);
    expect(parsed.fileBuffer).toBeNull();
  });

  it("ingests artwork to storage and fails cleanly if slug already exists when failIfExists=true", async () => {
    const storage = await makeTempStorage();
    const imgBuf = await sharp({
      create: {
        width: 240,
        height: 160,
        channels: 3,
        background: { r: 230, g: 130, b: 50 },
      },
    })
      .jpeg()
      .toBuffer();

    const mockPrisma = {
      wallpaper: {
        findUnique: vi.fn(async () => ({ id: "wp_existing", files: [] })),
      },
    } as never;

    await expect(
      ingestWallpaperAsset({
        prisma: mockPrisma,
        storage,
        sourceBuffer: imgBuf,
        title: "Amber Ridge",
        categoryName: "Atmospheric Landscapes",
        tags: ["impasto"],
        tierRequired: "PRO",
        failIfExists: true,
      })
    ).rejects.toBeInstanceOf(WallpaperAlreadyExistsError);

    const wpUpsert = vi.fn(async () => ({ id: "wp_new" }));
    const fileUpsert = vi.fn(async () => ({}));
    const freshPrisma = {
      wallpaper: {
        findUnique: vi.fn(async () => null),
      },
      category: {
        upsert: vi.fn(async () => ({ id: "cat_1" })),
      },
      tag: {
        upsert: vi.fn(async () => ({ id: "tag_1" })),
      },
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          wallpaper: { upsert: wpUpsert, update: wpUpsert },
          wallpaperTag: { deleteMany: vi.fn(), createMany: vi.fn() },
          wallpaperFile: { upsert: fileUpsert },
        }),
    } as never;

    const result = await ingestWallpaperAsset({
      prisma: freshPrisma,
      storage,
      sourceBuffer: imgBuf,
      title: "Sunset Cliffs",
      categoryName: "Coastal & Maritime",
      tags: ["ocean", "sunset"],
      tierRequired: "PRO",
      description: "Layered impasto sea cliffs.",
      format: "jpg",
      published: true,
    });

    expect(result.status).toBe("uploaded");
    expect(result.slug).toBe("sunset-cliffs");
    expect(result.variantCount).toBe(5);
    expect(fileUpsert).toHaveBeenCalledTimes(5);

    const preview = await storage.getObject(
      "public",
      "previews/sunset-cliffs-preview.webp"
    );
    const thumb = await storage.getObject(
      "public",
      "thumbnails/sunset-cliffs-thumb.webp"
    );
    const privateMaster = await storage.getObject(
      "private",
      "wallpapers/sunset-cliffs/laptop_16_9.jpg"
    );
    expect(preview.sizeBytes).toBeGreaterThan(0);
    expect(thumb.sizeBytes).toBeGreaterThan(0);
    expect(privateMaster.sizeBytes).toBeGreaterThan(0);
  });
});
