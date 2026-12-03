import { DeliveryMethod } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { canAccessWallpaperTier } from "@/lib/auth/entitlements";
import { getCurrentUser, verifySameOriginCsrf } from "@/lib/auth/session";
import { DEVICE_LABELS } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { buildWallpaperDeliveryEmail } from "@/lib/email/templates";
import { getClientIp } from "@/lib/rate-limit";
import { getStorageDriver } from "@/lib/storage";

const TEN_MEGABYTES = 10 * 1024 * 1024;

const EmailDownloadSchema = z.object({
  fileId: z.string().trim().min(1),
});

export async function POST(req: NextRequest) {
  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Please sign in to email wallpapers to yourself." },
      { status: 401 }
    );
  }

  const body = await req.json();
  const parsed = EmailDownloadSchema.safeParse(body);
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
        error: `Upgrade to ${file.wallpaper.tierRequired} to email this wallpaper.`,
      },
      { status: 403 }
    );
  }

  const ip = getClientIp(req);
  const hourlyLimit = Math.max(
    1,
    Number(process.env.RATE_LIMIT_EMAILS_PER_HOUR ?? 10)
  );
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000);

  const [userEmails, ipEmails] = await Promise.all([
    prisma.download.count({
      where: {
        userId: user.id,
        deliveryMethod: DeliveryMethod.EMAIL,
        timestamp: { gte: hourAgo },
      },
    }),
    prisma.download.count({
      where: {
        ip,
        deliveryMethod: DeliveryMethod.EMAIL,
        timestamp: { gte: hourAgo },
      },
    }),
  ]);

  if (userEmails >= hourlyLimit || ipEmails >= hourlyLimit * 2) {
    await prisma.rateLimitHit
      .create({
        data: { scope: "email_hourly", actorKey: user.id, ip },
      })
      .catch(() => {});
    return NextResponse.json(
      {
        error: `Hourly email delivery limit (${hourlyLimit}/hour) reached. Please try again later.`,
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

  let attachment: { filename: string; content: Buffer; contentType: string } | undefined;
  if (file.sizeBytes < TEN_MEGABYTES) {
    try {
      const obj = await storage.getObject("private", file.storageKey);
      if (obj.sizeBytes < TEN_MEGABYTES) {
        attachment = {
          filename,
          content: obj.body,
          contentType: obj.contentType,
        };
      }
    } catch {
      // Master file unavailable in local seed placeholders: still send signed link
    }
  }

  const mail = buildWallpaperDeliveryEmail({
    wallpaperTitle: file.wallpaper.title,
    deviceLabel: DEVICE_LABELS[file.deviceType],
    dimensions: `${file.width}×${file.height}`,
    signedUrl: signed.url,
    expiresMinutes: Math.max(1, Math.round(signed.expiresInSeconds / 60)),
    attached: Boolean(attachment),
  });

  await sendEmail({
    to: user.email,
    ...mail,
    attachments: attachment ? [attachment] : undefined,
  });

  await prisma.download.create({
    data: {
      userId: user.id,
      fileId: file.id,
      ip,
      deliveryMethod: DeliveryMethod.EMAIL,
    },
  });

  return NextResponse.json({
    ok: true,
    attached: Boolean(attachment),
    message: attachment
      ? `Sent to ${user.email} with file attached + expiring link.`
      : `Sent to ${user.email} with expiring download link (file exceeds 10 MB attachment limit).`,
  });
}
