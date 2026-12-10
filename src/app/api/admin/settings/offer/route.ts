import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { writeAdminAuditLog } from "@/lib/admin/audit";
import { requireVerifiedAdminApi } from "@/lib/admin/auth";
import { prisma } from "@/lib/db";
import { getClientIp } from "@/lib/rate-limit";
import {
  DEFAULT_OFFER_BADGE,
  DEFAULT_OFFER_BANNER_TEXT,
} from "@/lib/settings";

const OptionalCompareMinorSchema = z
  .number()
  .int()
  .min(0)
  .max(10_000_000)
  .nullable();

const OfferUpdateSchema = z.object({
  offerEnabled: z.boolean(),
  offerBadge: z.string().trim().max(48).optional(),
  offerBannerText: z.string().trim().max(180).optional(),
  starterCompareUsd: OptionalCompareMinorSchema,
  proCompareUsd: OptionalCompareMinorSchema,
  starterCompareInr: OptionalCompareMinorSchema,
  proCompareInr: OptionalCompareMinorSchema,
});

function normalizeCompareMinor(val: number | null): number | null {
  if (val === null || val <= 0) return null;
  return val;
}

export async function POST(req: NextRequest) {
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

  const parsed = OfferUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid offer payload." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const offerBadge = data.offerBadge?.trim() || DEFAULT_OFFER_BADGE;
  const offerBannerText =
    data.offerBannerText?.trim() || DEFAULT_OFFER_BANNER_TEXT;

  const starterUsd = normalizeCompareMinor(data.starterCompareUsd);
  const proUsd = normalizeCompareMinor(data.proCompareUsd);
  const starterInr = normalizeCompareMinor(data.starterCompareInr);
  const proInr = normalizeCompareMinor(data.proCompareInr);

  const updated = await prisma.siteSettings.upsert({
    where: { id: "default" },
    update: {
      offerEnabled: data.offerEnabled,
      offerBadge,
      offerBannerText,
      offerStarterCompareUsd: starterUsd,
      offerProCompareUsd: proUsd,
      offerStarterCompareInr: starterInr,
      offerProCompareInr: proInr,
      updatedBy: admin.email,
    },
    create: {
      id: "default",
      offerEnabled: data.offerEnabled,
      offerBadge,
      offerBannerText,
      offerStarterCompareUsd: starterUsd,
      offerProCompareUsd: proUsd,
      offerStarterCompareInr: starterInr,
      offerProCompareInr: proInr,
      updatedBy: admin.email,
    },
  });

  await writeAdminAuditLog({
    adminEmail: admin.email,
    action: "admin.offer_updated",
    target: "site_settings",
    metadata: {
      offerEnabled: updated.offerEnabled,
      offerBadge: updated.offerBadge,
      offerStarterCompareUsd: updated.offerStarterCompareUsd,
      offerProCompareUsd: updated.offerProCompareUsd,
      offerStarterCompareInr: updated.offerStarterCompareInr,
      offerProCompareInr: updated.offerProCompareInr,
    },
    ip: getClientIp(req),
  });

  return NextResponse.json({
    ok: true,
    offer: {
      offerEnabled: updated.offerEnabled,
      offerBadge: updated.offerBadge,
      offerBannerText: updated.offerBannerText,
      compareAt: {
        STARTER: {
          USD: updated.offerStarterCompareUsd,
          INR: updated.offerStarterCompareInr,
        },
        PRO: {
          USD: updated.offerProCompareUsd,
          INR: updated.offerProCompareInr,
        },
      },
      dismissKey: `${updated.offerBannerText}:${updated.updatedAt.getTime()}`,
    },
  });
}
