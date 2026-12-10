import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { z } from "zod";
import { writeAdminAuditLog } from "@/lib/admin/audit";
import { requireVerifiedAdminApi } from "@/lib/admin/auth";
import { readWallpaperFormData } from "@/lib/admin/wallpaper-upload";
import { prisma } from "@/lib/db";
import {
  MAX_WALLPAPER_UPLOAD_BYTES,
  validateUploadedWallpaperImage,
} from "@/lib/pipeline/ingest";
import { getClientIp } from "@/lib/rate-limit";
import {
  DEFAULT_HERO_IMAGE_URL,
  HOMEPAGE_CATEGORY_HIDDEN_VALUE,
} from "@/lib/settings";
import { getStorageDriver } from "@/lib/storage";

const HomepagePatchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("reset_hero") }),
  z.object({
    action: z.literal("set_showcase"),
    wallpaperIds: z
      .array(z.string().trim().min(1))
      .max(6, "Select up to 6 showcase wallpapers."),
  }),
  z.object({
    action: z.literal("set_categories"),
    categorySlugs: z
      .array(z.string().trim())
      .max(2, "Select up to 2 featured homepage categories."),
  }),
]);

export async function POST(req: NextRequest) {
  const admin = await requireVerifiedAdminApi(req);
  if (!admin) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const parsedForm = await readWallpaperFormData(req);
  if ("errorResponse" in parsedForm) {
    return parsedForm.errorResponse;
  }

  const rawFile = parsedForm.formData.get("file");
  if (!rawFile || typeof rawFile !== "object" || !("arrayBuffer" in rawFile)) {
    return NextResponse.json(
      { error: "Please attach a hero image file." },
      { status: 400 }
    );
  }

  const fileObj = rawFile as File;
  if (fileObj.size === 0) {
    return NextResponse.json(
      { error: "Uploaded hero image file is empty." },
      { status: 400 }
    );
  }
  if (fileObj.size > MAX_WALLPAPER_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "Uploaded image exceeds the 50 MB limit." },
      { status: 400 }
    );
  }

  try {
    const sourceBuffer = Buffer.from(await fileObj.arrayBuffer());
    await validateUploadedWallpaperImage(sourceBuffer);

    const webpBuffer = await sharp(sourceBuffer)
      .rotate()
      .resize({
        width: 2560,
        height: 1600,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 92 })
      .toBuffer();

    const storage = getStorageDriver();
    const existing = await prisma.siteSettings.findUnique({
      where: { id: "default" },
      select: { heroImageKey: true },
    });

    const newKey = `site/hero-${Date.now()}.webp`;
    await storage.putObject({
      visibility: "public",
      key: newKey,
      body: webpBuffer,
      contentType: "image/webp",
    });

    const newUrl = storage.getPublicUrl(newKey);

    await prisma.siteSettings.upsert({
      where: { id: "default" },
      update: {
        heroImageUrl: newUrl,
        heroImageKey: newKey,
        updatedBy: admin.email,
      },
      create: {
        id: "default",
        heroImageUrl: newUrl,
        heroImageKey: newKey,
        updatedBy: admin.email,
      },
    });

    if (existing?.heroImageKey && existing.heroImageKey !== newKey) {
      await storage.deleteObject("public", existing.heroImageKey).catch(() => undefined);
    }

    await writeAdminAuditLog({
      adminEmail: admin.email,
      action: "admin.homepage_hero_updated",
      target: "site_settings",
      metadata: { heroImageKey: newKey, heroImageUrl: newUrl },
      ip: getClientIp(req),
    });

    return NextResponse.json({ ok: true, heroImageUrl: newUrl });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update hero image.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  const admin = await requireVerifiedAdminApi(req);
  if (!admin) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = HomepagePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload." },
      { status: 400 }
    );
  }

  if (parsed.data.action === "reset_hero") {
    const existing = await prisma.siteSettings.findUnique({
      where: { id: "default" },
      select: { heroImageKey: true },
    });

    await prisma.siteSettings.upsert({
      where: { id: "default" },
      update: {
        heroImageUrl: null,
        heroImageKey: null,
        updatedBy: admin.email,
      },
      create: {
        id: "default",
        heroImageUrl: null,
        heroImageKey: null,
        updatedBy: admin.email,
      },
    });

    if (existing?.heroImageKey) {
      const storage = getStorageDriver();
      await storage.deleteObject("public", existing.heroImageKey).catch(() => undefined);
    }

    await writeAdminAuditLog({
      adminEmail: admin.email,
      action: "admin.homepage_hero_reset",
      target: "site_settings",
      ip: getClientIp(req),
    });

    return NextResponse.json({
      ok: true,
      heroImageUrl: DEFAULT_HERO_IMAGE_URL,
      isCustom: false,
    });
  }

  if (parsed.data.action === "set_categories") {
    const rawSlugs = [
      parsed.data.categorySlugs[0]?.trim() ?? "",
      parsed.data.categorySlugs[1]?.trim() ?? "",
    ];
    const specificSlugs = rawSlugs.filter(
      (s) => s !== "" && s !== HOMEPAGE_CATEGORY_HIDDEN_VALUE
    );

    if (specificSlugs.length > 0) {
      if (new Set(specificSlugs).size !== specificSlugs.length) {
        return NextResponse.json(
          { error: "Please choose two different categories for the homepage sections." },
          { status: 400 }
        );
      }

      const foundCategories = await prisma.category.findMany({
        where: { slug: { in: specificSlugs } },
        select: { slug: true },
      });
      const validSet = new Set(foundCategories.map((c) => c.slug));
      const invalidSlug = specificSlugs.find((s) => !validSet.has(s));
      if (invalidSlug) {
        return NextResponse.json(
          { error: `Category "${invalidSlug}" does not exist.` },
          { status: 400 }
        );
      }
    }

    await prisma.siteSettings.upsert({
      where: { id: "default" },
      update: {
        homepageCategorySlugs: rawSlugs,
        updatedBy: admin.email,
      },
      create: {
        id: "default",
        homepageCategorySlugs: rawSlugs,
        updatedBy: admin.email,
      },
    });

    await writeAdminAuditLog({
      adminEmail: admin.email,
      action: "admin.homepage_categories_updated",
      target: "site_settings",
      metadata: { homepageCategorySlugs: rawSlugs },
      ip: getClientIp(req),
    });

    return NextResponse.json({
      ok: true,
      homepageCategorySlugs: rawSlugs,
    });
  }

  const dedupedIds = Array.from(new Set(parsed.data.wallpaperIds)).slice(0, 6);

  if (dedupedIds.length > 0) {
    const publishedMatches = await prisma.wallpaper.findMany({
      where: {
        id: { in: dedupedIds },
        published: true,
      },
      select: { id: true },
    });
    const validSet = new Set(publishedMatches.map((w) => w.id));
    const missingId = dedupedIds.find((id) => !validSet.has(id));
    if (missingId) {
      return NextResponse.json(
        {
          error:
            "Every showcase item must be a published wallpaper in your Library.",
        },
        { status: 400 }
      );
    }
  }

  await prisma.siteSettings.upsert({
    where: { id: "default" },
    update: {
      showcaseWallpaperIds: dedupedIds,
      updatedBy: admin.email,
    },
    create: {
      id: "default",
      showcaseWallpaperIds: dedupedIds,
      updatedBy: admin.email,
    },
  });

  await writeAdminAuditLog({
    adminEmail: admin.email,
    action: "admin.homepage_showcase_updated",
    target: "site_settings",
    metadata: { showcaseWallpaperIds: dedupedIds },
    ip: getClientIp(req),
  });

  return NextResponse.json({
    ok: true,
    showcaseWallpaperIds: dedupedIds,
  });
}
