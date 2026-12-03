import { AnalyticsEventType } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  AttributionSchema,
  CONSENT_COOKIE_NAME,
  sanitizeLandingPath,
} from "@/lib/analytics/attribution";
import { recordAnalyticsEvent } from "@/lib/analytics/events";
import { prisma } from "@/lib/db";

const SamplePackSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").toLowerCase(),
  anonSessionId: z.string().trim().max(80).optional(),
  attribution: AttributionSchema.optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = SamplePackSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid email address." },
        { status: 400 }
      );
    }

    const consentGranted =
      req.cookies.get(CONSENT_COOKIE_NAME)?.value === "granted";
    const attr = consentGranted ? parsed.data.attribution : undefined;

    await prisma.emailSignup.upsert({
      where: { email: parsed.data.email },
      update: {},
      create: {
        email: parsed.data.email,
        source: "sample_pack",
        utmSource: attr?.utmSource ?? null,
        utmMedium: attr?.utmMedium ?? null,
        utmCampaign: attr?.utmCampaign ?? null,
        referrerDomain: attr?.referrerDomain ?? null,
        landingPage: sanitizeLandingPath(attr?.landingPage) ?? null,
      },
    });

    if (consentGranted && parsed.data.anonSessionId) {
      await recordAnalyticsEvent({
        eventType: AnalyticsEventType.SIGNUP,
        anonSessionId: parsed.data.anonSessionId,
        path: "/",
        attribution: attr,
      }).catch(() => {});
    }

    return NextResponse.json({
      ok: true,
      message: "Sample pack unlocked. Preview all 6 complimentary paintings in the gallery.",
      galleryUrl: "/gallery?tier=FREE",
    });
  } catch (err) {
    console.error("Sample pack signup failed:", err);
    return NextResponse.json(
      { error: "Could not register your email right now. Please try again." },
      { status: 500 }
    );
  }
}
