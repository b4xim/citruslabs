import { AdminRole } from "@prisma/client";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { NextRequest } from "next/server";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DELETE as deleteWallpaper } from "@/app/api/admin/wallpapers/[id]/route";
import { parseWallpaperMultipart } from "@/lib/admin/wallpaper-upload";
import { prisma } from "@/lib/db";
import {
  ingestWallpaperAsset,
  validateUploadedWallpaperImage,
  WallpaperAlreadyExistsError,
} from "@/lib/pipeline/ingest";
import * as storageModule from "@/lib/storage";
import { LocalStorageDriver } from "@/lib/storage/local";

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) =>
      name === "citruslabs_admin_session"
        ? { value: "mock-admin-session-token" }
        : undefined,
  })),
  headers: vi.fn(async () => new Headers()),
}));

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
    fd.append(
      "additionalCategories",
      JSON.stringify(["Coastal & Maritime", "Atmospheric Landscapes", "Minimalist", "coastal-maritime"])
    );
    fd.append("tags", "impasto, warm-ochre; impasto");
    fd.append("tierRequired", "starter");
    fd.append("orientation", "AUTO");
    fd.append("format", "png");
    fd.append("published", "false");
    fd.append("mobileOnly", "true");

    const parsed = await parseWallpaperMultipart(fd);
    expect(parsed.title).toBe("Amber Canyon Study");
    expect(parsed.categoryName).toBe("Atmospheric Landscapes");
    expect(parsed.additionalCategories).toEqual(["Coastal & Maritime", "Minimalist"]);
    expect(parsed.tags).toEqual(["impasto", "warm-ochre"]);
    expect(parsed.tierRequired).toBe("STARTER");
    expect(parsed.orientation).toBeUndefined();
    expect(parsed.format).toBe("png");
    expect(parsed.published).toBe(false);
    expect(parsed.mobileOnly).toBe(true);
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

    const mobileWpUpsert = vi.fn(async () => ({ id: "wp_mobile" }));
    const mobileFileUpsert = vi.fn(async () => ({}));
    const mobilePrisma = {
      wallpaper: { findUnique: vi.fn(async () => null) },
      category: { upsert: vi.fn(async () => ({ id: "cat_1" })) },
      tag: { upsert: vi.fn(async () => ({ id: "tag_1" })) },
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          wallpaper: { upsert: mobileWpUpsert, update: mobileWpUpsert },
          wallpaperTag: { deleteMany: vi.fn(), createMany: vi.fn() },
          wallpaperFile: { upsert: mobileFileUpsert },
        }),
    } as never;

    const mobileResult = await ingestWallpaperAsset({
      prisma: mobilePrisma,
      storage,
      sourceBuffer: imgBuf,
      title: "Midnight Lockscreen Tide",
      categoryName: "Coastal & Maritime",
      tags: ["mobile"],
      tierRequired: "FREE",
      mobileOnly: true,
      format: "jpg",
      published: true,
    });
    expect(mobileResult.variantCount).toBe(2);
    expect(mobileFileUpsert).toHaveBeenCalledTimes(2);

    // Dual-image wallpaper: orange desktop source + blue mobile source
    const blueMobileBuf = await sharp({
      create: {
        width: 120,
        height: 200,
        channels: 3,
        background: { r: 25, g: 85, b: 220 },
      },
    })
      .jpeg()
      .toBuffer();

    const dualWpUpsert = vi.fn(async () => ({ id: "wp_dual" }));
    const dualFileUpsert = vi.fn(async () => ({}));
    const dualPrisma = {
      wallpaper: { findUnique: vi.fn(async () => null) },
      category: { upsert: vi.fn(async () => ({ id: "cat_1" })) },
      tag: { upsert: vi.fn(async () => ({ id: "tag_1" })) },
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          wallpaper: { upsert: dualWpUpsert, update: dualWpUpsert },
          wallpaperTag: { deleteMany: vi.fn(), createMany: vi.fn() },
          wallpaperFile: { upsert: dualFileUpsert },
        }),
    } as never;

    const dualResult = await ingestWallpaperAsset({
      prisma: dualPrisma,
      storage,
      sourceBuffer: imgBuf,
      mobileBuffer: blueMobileBuf,
      title: "Dual Ocean Sunset",
      categoryName: "Coastal & Maritime",
      tags: ["ocean"],
      tierRequired: "PRO",
      mobileOnly: false,
      format: "jpg",
      published: true,
    });
    expect(dualResult.variantCount).toBe(5);
    expect(
      await storage.exists("public", "previews/dual-ocean-sunset-mobile-preview.webp")
    ).toBe(true);
    expect(
      await storage.exists("public", "thumbnails/dual-ocean-sunset-mobile-thumb.webp")
    ).toBe(true);

    // Verify phone_9_16 variant comes from blueMobileBuf (predominantly blue), while laptop comes from orange imgBuf
    const phoneObj = await storage.getObject(
      "private",
      "wallpapers/dual-ocean-sunset/phone_9_16.jpg"
    );
    const laptopObj = await storage.getObject(
      "private",
      "wallpapers/dual-ocean-sunset/laptop_16_9.jpg"
    );
    const phoneStats = await sharp(phoneObj.body).stats();
    const laptopStats = await sharp(laptopObj.body).stats();
    expect(phoneStats.channels[2].mean).toBeGreaterThan(phoneStats.channels[0].mean);
    expect(laptopStats.channels[0].mean).toBeGreaterThan(laptopStats.channels[2].mean);
  });

  it("deletes a wallpaper, removes its stored files, and strips homepage showcase pins", async () => {
    process.env.ADMIN_HOST = "admin.citruslabs.com";
    const storage = await makeTempStorage();
    await storage.putObject({
      visibility: "public",
      key: "previews/old-preview.webp",
      body: Buffer.from("preview"),
      contentType: "image/webp",
    });
    await storage.putObject({
      visibility: "public",
      key: "thumbnails/old-thumb.webp",
      body: Buffer.from("thumb"),
      contentType: "image/webp",
    });
    await storage.putObject({
      visibility: "public",
      key: "previews/old-mobile-preview.webp",
      body: Buffer.from("mpreview"),
      contentType: "image/webp",
    });
    await storage.putObject({
      visibility: "public",
      key: "thumbnails/old-mobile-thumb.webp",
      body: Buffer.from("mthumb"),
      contentType: "image/webp",
    });
    await storage.putObject({
      visibility: "private",
      key: "wallpapers/old/laptop.jpg",
      body: Buffer.from("master"),
      contentType: "image/jpeg",
    });

    const publicReq = new NextRequest(
      "https://citruslabs.com/api/admin/wallpapers/wp_del",
      { method: "DELETE", headers: { host: "citruslabs.com" } }
    );
    expect(
      (await deleteWallpaper(publicReq, { params: Promise.resolve({ id: "wp_del" }) }))
        .status
    ).toBe(404);

    const sessionSpy = vi
      .spyOn(prisma.adminSession, "findUnique")
      .mockResolvedValue({
        id: "sess_1",
        adminUserId: "adm_1",
        sessionToken: "hashed",
        totpVerified: true,
        ip: "127.0.0.1",
        expires: new Date(Date.now() + 60 * 60 * 1000),
        createdAt: new Date(),
        adminUser: {
          id: "adm_1",
          email: "ops@citruslabs.co",
          username: "ops",
          passwordHash: "scrypt:abc:def",
          role: AdminRole.ADMIN,
          isActive: true,
          totpSecretEncrypted: null,
          totpEnabled: true,
          failedAttempts: 0,
          lockedUntil: null,
          lastLoginAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      } as never);
    const findWpSpy = vi
      .spyOn(prisma.wallpaper, "findUnique")
      .mockResolvedValue({
        id: "wp_del",
        slug: "old-study",
        title: "Old Study",
        previewKey: "previews/old-preview.webp",
        thumbnailKey: "thumbnails/old-thumb.webp",
        mobilePreviewKey: "previews/old-mobile-preview.webp",
        mobileThumbnailKey: "thumbnails/old-mobile-thumb.webp",
        files: [{ storageKey: "wallpapers/old/laptop.jpg" }],
      } as never);
    const deleteWpSpy = vi
      .spyOn(prisma.wallpaper, "delete")
      .mockResolvedValue({ id: "wp_del" } as never);
    const findSettingsSpy = vi
      .spyOn(prisma.siteSettings, "findUnique")
      .mockResolvedValue({ showcaseWallpaperIds: ["wp_del", "wp_keep"] } as never);
    const updateSettingsSpy = vi
      .spyOn(prisma.siteSettings, "update")
      .mockResolvedValue({} as never);
    const auditSpy = vi
      .spyOn(prisma.adminAuditLog, "create")
      .mockResolvedValue({} as never);
    const storageSpy = vi
      .spyOn(storageModule, "getStorageDriver")
      .mockReturnValue(storage);

    try {
      const adminReq = new NextRequest(
        "https://admin.citruslabs.com/api/admin/wallpapers/wp_del",
        { method: "DELETE", headers: { host: "admin.citruslabs.com" } }
      );
      const res = await deleteWallpaper(adminReq, {
        params: Promise.resolve({ id: "wp_del" }),
      });
      expect(res.status).toBe(200);
      expect(deleteWpSpy).toHaveBeenCalledWith({ where: { id: "wp_del" } });
      expect(updateSettingsSpy).toHaveBeenCalledWith({
        where: { id: "default" },
        data: { showcaseWallpaperIds: ["wp_keep"] },
      });
      expect(await storage.exists("public", "previews/old-preview.webp")).toBe(false);
      expect(await storage.exists("public", "thumbnails/old-thumb.webp")).toBe(false);
      expect(
        await storage.exists("public", "previews/old-mobile-preview.webp")
      ).toBe(false);
      expect(
        await storage.exists("public", "thumbnails/old-mobile-thumb.webp")
      ).toBe(false);
      expect(await storage.exists("private", "wallpapers/old/laptop.jpg")).toBe(false);
      expect(auditSpy).toHaveBeenCalledTimes(1);
    } finally {
      sessionSpy.mockRestore();
      findWpSpy.mockRestore();
      deleteWpSpy.mockRestore();
      findSettingsSpy.mockRestore();
      updateSettingsSpy.mockRestore();
      auditSpy.mockRestore();
      storageSpy.mockRestore();
    }
  });

  it("upserts and syncs primary and additional categories on ingest", async () => {
    const storage = await makeTempStorage();
    const imgBuf = await sharp({
      create: {
        width: 240,
        height: 160,
        channels: 3,
        background: { r: 90, g: 140, b: 200 },
      },
    })
      .jpeg()
      .toBuffer();

    const wpCatDelete = vi.fn(async () => ({}));
    const wpCatCreate = vi.fn(async () => ({}));
    let catSeq = 0;
    const catUpsert = vi.fn(async ({ where }: { where: { slug: string } }) => ({
      id: `cat_${++catSeq}_${where.slug}`,
    }));
    const wpUpsert = vi.fn(async () => ({ id: "wp_multi" }));

    const multiPrisma = {
      wallpaper: { findUnique: vi.fn(async () => null) },
      category: { upsert: catUpsert },
      tag: { upsert: vi.fn(async () => ({ id: "tag_1" })) },
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          wallpaper: { upsert: wpUpsert, update: wpUpsert },
          wallpaperCategory: { deleteMany: wpCatDelete, createMany: wpCatCreate },
          wallpaperTag: { deleteMany: vi.fn(), createMany: vi.fn() },
          wallpaperFile: { upsert: vi.fn(async () => ({})) },
        }),
    } as never;

    await ingestWallpaperAsset({
      prisma: multiPrisma,
      storage,
      sourceBuffer: imgBuf,
      title: "Horizon Sea Study",
      categoryName: "Atmospheric Landscapes",
      additionalCategories: ["Coastal & Maritime", "Atmospheric Landscapes", "Abstract Minimal"],
      tags: ["horizon"],
      tierRequired: "PRO",
    });

    expect(catUpsert).toHaveBeenCalledTimes(3);
    expect(wpCatDelete).toHaveBeenCalledWith({ where: { wallpaperId: "wp_multi" } });
    expect(wpCatCreate).toHaveBeenCalledWith({
      data: [
        { wallpaperId: "wp_multi", categoryId: "cat_1_atmospheric-landscapes" },
        { wallpaperId: "wp_multi", categoryId: "cat_2_coastal-maritime" },
        { wallpaperId: "wp_multi", categoryId: "cat_3_abstract-minimal" },
      ],
      skipDuplicates: true,
    });
  });
});
