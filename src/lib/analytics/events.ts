import { AnalyticsEventType, Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  AttributionData,
  AttributionSchema,
  sanitizeAnalyticsMetadata,
  sanitizeLandingPath,
} from "./attribution";

export async function recordAnalyticsEvent(params: {
  eventType: AnalyticsEventType;
  anonSessionId: string;
  path: string;
  attribution?: AttributionData | null;
  metadata?: Record<string, unknown> | null;
  db?: PrismaClient;
}): Promise<void> {
  const db = params.db ?? prisma;
  const parsedAttr = AttributionSchema.safeParse(params.attribution ?? {});
  const attr = parsedAttr.success ? parsedAttr.data : {};
  const cleanPath = sanitizeLandingPath(params.path) ?? "/";
  const cleanMeta = sanitizeAnalyticsMetadata(params.metadata);

  await db.analyticsEvent.create({
    data: {
      eventType: params.eventType,
      anonSessionId: params.anonSessionId.slice(0, 80),
      path: cleanPath,
      utmSource: attr.utmSource ?? null,
      utmMedium: attr.utmMedium ?? null,
      utmCampaign: attr.utmCampaign ?? null,
      referrerDomain: attr.referrerDomain ?? null,
      landingPage: sanitizeLandingPath(attr.landingPage) ?? null,
      metadata: (cleanMeta ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });
}
