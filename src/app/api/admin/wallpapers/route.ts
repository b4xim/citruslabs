import { NextRequest, NextResponse } from "next/server";
import { writeAdminAuditLog } from "@/lib/admin/audit";
import { requireVerifiedAdminApi } from "@/lib/admin/auth";
import {
  parseWallpaperMultipart,
  readWallpaperFormData,
} from "@/lib/admin/wallpaper-upload";
import { prisma } from "@/lib/db";
import {
  ingestWallpaperAsset,
  validateUploadedWallpaperImage,
  WallpaperAlreadyExistsError,
} from "@/lib/pipeline/ingest";
import { getClientIp } from "@/lib/rate-limit";
import { getStorageDriver } from "@/lib/storage";

export async function POST(req: NextRequest) {
  const admin = await requireVerifiedAdminApi(req);
  if (!admin) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const parsedForm = await readWallpaperFormData(req);
  if ("errorResponse" in parsedForm) {
    return parsedForm.errorResponse;
  }
  const { formData } = parsedForm;

  try {
    const fields = await parseWallpaperMultipart(formData);
    if (!fields.fileBuffer) {
      return NextResponse.json(
        { error: "Please attach an artwork image file." },
        { status: 400 }
      );
    }

    await validateUploadedWallpaperImage(fields.fileBuffer);
    if (fields.mobileFileBuffer) {
      await validateUploadedWallpaperImage(fields.mobileFileBuffer);
    }
    const storage = getStorageDriver();

    const result = await ingestWallpaperAsset({
      prisma,
      storage,
      sourceBuffer: fields.fileBuffer,
      title: fields.title,
      slug: fields.slug || undefined,
      categoryName: fields.categoryName,
      additionalCategories: fields.additionalCategories,
      tags: fields.tags,
      tierRequired: fields.tierRequired,
      description: fields.description,
      orientation: fields.orientation,
      format: fields.format,
      published: fields.published,
      mobileOnly: fields.mobileOnly,
      mobileBuffer: fields.mobileFileBuffer,
      force: true,
      failIfExists: true,
    });

    await writeAdminAuditLog({
      adminEmail: admin.email,
      action: "wallpaper.upload",
      target: result.slug,
      metadata: {
        wallpaperId: result.wallpaperId,
        tierRequired: fields.tierRequired,
        categoryName: fields.categoryName,
        additionalCategories: fields.additionalCategories,
        format: fields.format,
        published: fields.published,
        mobileOnly: fields.mobileOnly,
        hasSeparateMobile: Boolean(fields.mobileFileBuffer && !fields.mobileOnly),
        variantCount: result.variantCount,
      },
      ip: getClientIp(req),
    });

    return NextResponse.json({ ok: true, wallpaper: result }, { status: 201 });
  } catch (err) {
    if (err instanceof WallpaperAlreadyExistsError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    const message =
      err instanceof Error ? err.message : "Failed to upload wallpaper.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
