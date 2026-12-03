import { AnalyticsEventType } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  AttributionSchema,
  CONSENT_COOKIE_NAME,
} from "@/lib/analytics/attribution";
import { recordAnalyticsEvent } from "@/lib/analytics/events";
import { verifySameOriginCsrf } from "@/lib/auth/session";

const EventBodySchema = z.object({
  eventType: z.enum([
    "page_view",
    "signup",
    "checkout_started",
    "purchase",
    "download",
  ]),
  anonSessionId: z.string().trim().min(8).max(80),
  path: z.string().trim().min(1).max(200),
  attribution: AttributionSchema.optional(),
  metadata: z.record(z.unknown()).optional(),
});

const TYPE_MAP: Record<
  z.infer<typeof EventBodySchema>["eventType"],
  AnalyticsEventType
> = {
  page_view: AnalyticsEventType.PAGE_VIEW,
  signup: AnalyticsEventType.SIGNUP,
  checkout_started: AnalyticsEventType.CHECKOUT_STARTED,
  purchase: AnalyticsEventType.PURCHASE,
  download: AnalyticsEventType.DOWNLOAD,
};

export async function POST(req: NextRequest) {
  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  // Respect EU consent cookie strictly server-side
  const consent = req.cookies.get(CONSENT_COOKIE_NAME)?.value;
  if (consent !== "granted") {
    return NextResponse.json({ ok: false, consentRequired: true }, { status: 202 });
  }

  const body = await req.json();
  const parsed = EventBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid analytics event" }, { status: 400 });
  }

  if (parsed.data.path.startsWith("/admin")) {
    return NextResponse.json({ ok: false }, { status: 202 });
  }

  await recordAnalyticsEvent({
    eventType: TYPE_MAP[parsed.data.eventType],
    anonSessionId: parsed.data.anonSessionId,
    path: parsed.data.path,
    attribution: parsed.data.attribution,
    metadata: parsed.data.metadata,
  });

  return NextResponse.json({ ok: true });
}
