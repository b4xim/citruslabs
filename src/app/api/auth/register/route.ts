import { AnalyticsEventType } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  AttributionSchema,
  CONSENT_COOKIE_NAME,
  sanitizeLandingPath,
} from "@/lib/analytics/attribution";
import { recordAnalyticsEvent } from "@/lib/analytics/events";
import {
  attachUserSessionCookie,
  registerUserWithEmail,
  sanitizeNextRedirect,
  verifySameOriginCsrf,
} from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { syncResendAudienceContact } from "@/lib/email/audience";
import { checkSlidingMemoryRateLimit, getClientIp } from "@/lib/rate-limit";
import { maintenanceJsonResponseIfActive } from "@/lib/settings";

const RegisterSchema = z.object({
  name: z.string().trim().max(80).optional().default(""),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password is too long."),
  next: z.string().optional(),
  marketingOptIn: z.boolean().optional().default(false),
  anonSessionId: z.string().trim().max(80).optional(),
  attribution: AttributionSchema.optional(),
});

export async function POST(req: NextRequest) {
  const maint = await maintenanceJsonResponseIfActive();
  if (maint) return maint;

  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const ipLimit = checkSlidingMemoryRateLimit({
    key: `user-register:ip:${ip}`,
    limit: 15,
    windowMs: 60 * 60 * 1000,
  });
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again later." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = RegisterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid registration input." },
      { status: 400 }
    );
  }

  const result = await registerUserWithEmail({
    email: parsed.data.email,
    password: parsed.data.password,
    name: parsed.data.name,
    marketingOptIn: parsed.data.marketingOptIn,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  const consentGranted =
    req.cookies.get(CONSENT_COOKIE_NAME)?.value === "granted";
  const attr = consentGranted ? parsed.data.attribution : undefined;

  await prisma.emailSignup
    .upsert({
      where: { email: parsed.data.email },
      update: {
        ...(parsed.data.marketingOptIn ? { marketingOptIn: true } : {}),
      },
      create: {
        email: parsed.data.email,
        source: "register",
        marketingOptIn: parsed.data.marketingOptIn,
        utmSource: attr?.utmSource ?? null,
        utmMedium: attr?.utmMedium ?? null,
        utmCampaign: attr?.utmCampaign ?? null,
        referrerDomain: attr?.referrerDomain ?? null,
        landingPage: sanitizeLandingPath(attr?.landingPage) ?? null,
      },
    })
    .catch(() => {});

  if (parsed.data.marketingOptIn) {
    await syncResendAudienceContact({
      email: parsed.data.email,
      name: parsed.data.name,
      subscribed: true,
    });
  }

  if (consentGranted && parsed.data.anonSessionId) {
    await recordAnalyticsEvent({
      eventType: AnalyticsEventType.SIGNUP,
      anonSessionId: parsed.data.anonSessionId,
      path: "/",
      attribution: attr,
    }).catch(() => {});
  }

  const nextPath = sanitizeNextRedirect(parsed.data.next, "/vault");
  const res = NextResponse.json(
    { ok: true, redirectTo: nextPath },
    { status: 201 }
  );
  attachUserSessionCookie(res, result.sessionToken, result.expiresAt);
  return res;
}
