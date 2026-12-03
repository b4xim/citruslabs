import { DeliveryMethod } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { canAccessWallpaperTier } from "@/lib/auth/entitlements";
import { getCurrentUser, verifySameOriginCsrf } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { getClientIp } from "@/lib/rate-limit";
import { maintenanceJsonResponseIfActive } from "@/lib/settings";
import { getStorageDriver } from "@/lib/storage";

const DownloadRequestSchema = z.object({
  fileId: z.string().trim().min(1),
});

export async function POST(req: NextRequest) {
  const maint = await maintenanceJsonResponseIfActive();
  if (maint) return maint;

  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Please sign in to download full-resolution files." },
      { status: 401 }
    );
  }

  const body = await req.json();
  const parsed = DownloadRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid file ID." }, { status: 400 });
  }

  const file = await prisma.wallpaperFile.findUnique({
    where: { id: parsed.data.fileId },
    include: {
      wallpaper: {
        select: {
          id: true,
          slug: true,
          title: true,
          tierRequired: true,
          published: true,
        },
      },
    },
  });

  if (!file || !file.wallpaper.published) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  if (
    !canAccessWallpaperTier({
      userTier: user.tier,
      requiredTier: file.wallpaper.tierRequired,
    })
  ) {
    return NextResponse.json(
      {
        error: `Upgrade to ${file.wallpaper.tierRequired} to download this wallpaper.`,
      },
      { status: 403 }
    );
  }

  const ip = getClientIp(req);
  const dailyLimit = Math.max(
    1,
    Number(process.env.RATE_LIMIT_DOWNLOADS_PER_DAY ?? 50)
  );
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [userDownloads, ipDownloads] = await Promise.all([
    prisma.download.count({
      where: { userId: user.id, timestamp: { gte: dayAgo } },
    }),
    prisma.download.count({
      where: { ip, timestamp: { gte: dayAgo } },
    }),
  ]);

  if (userDownloads >= dailyLimit || ipDownloads >= dailyLimit * 2) {
    await prisma.rateLimitHit
      .create({
        data: { scope: "download_daily", actorKey: user.id, ip },
      })
      .catch(() => {});
    return NextResponse.json(
      {
        error: `Daily download limit (${dailyLimit}/day) reached. Please try again tomorrow.`,
      },
      { status: 429 }
    );
  }

  const filename = `${file.wallpaper.slug}-${file.deviceType.toLowerCase()}.${file.format}`;
  const storage = getStorageDriver();
  const signed = await storage.getSignedPrivateUrl({
    key: file.storageKey,
    downloadFilename: filename,
  });

  await prisma.download.create({
    data: {
      userId: user.id,
      fileId: file.id,
      ip,
      deliveryMethod: DeliveryMethod.DIRECT,
    },
  });

  return NextResponse.json({
    downloadUrl: signed.url,
    expiresAt: signed.expiresAt.toISOString(),
    expiresInSeconds: signed.expiresInSeconds,
    filename,
  });
}
