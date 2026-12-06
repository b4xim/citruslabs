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
  updateWallpaperMetadata,
  validateUploadedWallpaperImage,
  WallpaperAlreadyExistsError,
} from "@/lib/pipeline/ingest";
import { getClientIp } from "@/lib/rate-limit";
import { getStorageDriver } from "@/lib/storage";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireVerifiedAdminApi(req);
  if (!admin) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { id } = await context.params;

  const parsedForm = await readWallpaperFormData(req);
  if ("errorResponse" in parsedForm) {
    return parsedForm.errorResponse;
  }
  const { formData } = parsedForm;

  try {
    const fields = await parseWallpaperMultipart(formData);

    if (fields.fileBuffer) {
      await validateUploadedWallpaperImage(fields.fileBuffer);
      const storage = getStorageDriver();

      const existing = await prisma.wallpaper.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!existing) {
        return NextResponse.json(
          { error: "Wallpaper not found." },
          { status: 404 }
        );
      }

      const result = await ingestWallpaperAsset({
        prisma,
        storage,
        sourceBuffer: fields.fileBuffer,
        wallpaperId: id,
        title: fields.title,
        slug: fields.slug || undefined,
        categoryName: fields.categoryName,
        tags: fields.tags,
        tierRequired: fields.tierRequired,
        description: fields.description,
        orientation: fields.orientation,
        format: fields.format,
        published: fields.published,
        mobileOnly: fields.mobileOnly,
        force: true,
      });

      await writeAdminAuditLog({
        adminEmail: admin.email,
        action: "wallpaper.update_with_image",
        target: result.slug,
        metadata: {
          wallpaperId: id,
          tierRequired: fields.tierRequired,
          categoryName: fields.categoryName,
          published: fields.published,
          mobileOnly: fields.mobileOnly,
        },
        ip: getClientIp(req),
      });

      return NextResponse.json({ ok: true, wallpaper: result });
    }

    const updated = await updateWallpaperMetadata({
      prisma,
      wallpaperId: id,
      title: fields.title,
      slug: fields.slug || undefined,
      categoryName: fields.categoryName,
      tags: fields.tags,
      tierRequired: fields.tierRequired,
      description: fields.description,
      orientation: fields.orientation,
      published: fields.published,
      mobileOnly: fields.mobileOnly,
    });

    if (!updated) {
      return NextResponse.json(
        { error: "Wallpaper not found." },
        { status: 404 }
      );
    }

    await writeAdminAuditLog({
      adminEmail: admin.email,
      action: "wallpaper.update_metadata",
      target: updated.slug,
      metadata: {
        wallpaperId: updated.id,
        tierRequired: updated.tierRequired,
        categoryName: fields.categoryName,
        published: updated.published,
        mobileOnly: updated.mobileOnly,
      },
      ip: getClientIp(req),
    });

    return NextResponse.json({ ok: true, wallpaper: updated });
  } catch (err) {
    if (err instanceof WallpaperAlreadyExistsError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    const message =
      err instanceof Error ? err.message : "Failed to update wallpaper.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireVerifiedAdminApi(req);
  if (!admin) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { id } = await context.params;
  const existing = await prisma.wallpaper.findUnique({
    where: { id },
    select: {
      id: true,
      slug: true,
      title: true,
      previewKey: true,
      thumbnailKey: true,
      files: {
        select: { storageKey: true },
      },
    },
  });

  if (!existing) {
    return NextResponse.json({ error: "Wallpaper not found." }, { status: 404 });
  }

  await prisma.wallpaper.delete({ where: { id } });

  // Remove from pinned homepage showcase if present
  const settings = await prisma.siteSettings
    .findUnique({
      where: { id: "default" },
      select: { showcaseWallpaperIds: true },
    })
    .catch(() => null);

  if (settings?.showcaseWallpaperIds?.includes(id)) {
    await prisma.siteSettings
      .update({
        where: { id: "default" },
        data: {
          showcaseWallpaperIds: settings.showcaseWallpaperIds.filter(
            (itemId) => itemId !== id
          ),
        },
      })
      .catch(() => undefined);
  }

  const storage = getStorageDriver();
  const deleteTasks: Promise<void>[] = [];
  if (existing.previewKey) {
    deleteTasks.push(storage.deleteObject("public", existing.previewKey));
  }
  if (existing.thumbnailKey) {
    deleteTasks.push(storage.deleteObject("public", existing.thumbnailKey));
  }
  for (const f of existing.files) {
    deleteTasks.push(storage.deleteObject("private", f.storageKey));
  }
  await Promise.allSettled(deleteTasks);

  await writeAdminAuditLog({
    adminEmail: admin.email,
    action: "wallpaper.delete",
    target: existing.slug,
    metadata: {
      wallpaperId: existing.id,
      title: existing.title,
      deletedFileCount: existing.files.length,
    },
    ip: getClientIp(req),
  });

  return NextResponse.json({ ok: true, deletedId: existing.id });
}
