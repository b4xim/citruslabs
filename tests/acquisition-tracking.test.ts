import { AnalyticsEventType } from "@prisma/client";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as analyticsPost } from "@/app/api/analytics/event/route";
import {
  extractReferrerDomain,
  sanitizeAnalyticsMetadata,
  sanitizeLandingPath,
} from "@/lib/analytics/attribution";
import { recordAnalyticsEvent } from "@/lib/analytics/events";

describe("Attribution sanitization and PII exclusion", () => {
  it("extracts referrer hostname only and ignores self-referrals", () => {
    expect(
      extractReferrerDomain("https://www.reddit.com/r/wallpaper?token=secret", "citruslabs.com")
    ).toBe("www.reddit.com");
    expect(
      extractReferrerDomain("https://citruslabs.com/gallery", "citruslabs.com")
    ).toBeUndefined();
    expect(extractReferrerDomain("javascript:alert(1)")).toBeUndefined();
  });

  it("strips query strings and hashes from landingPage paths", () => {
    expect(sanitizeLandingPath("/gallery?email=secret@user.com&utm_source=x")).toBe(
      "/gallery"
    );
    expect(sanitizeLandingPath("https://evil.com/phish")).toBeUndefined();
  });

  it("strips any PII keys from analytics metadata", () => {
    const clean = sanitizeAnalyticsMetadata({
      tier: "PRO",
      currency: "USD",
      email: "user@example.com",
      ip: "203.0.113.5",
      userId: "usr_123",
      name: "Alice",
    });

    expect(clean).toEqual({
      tier: "PRO",
      currency: "USD",
    });
  });
});

describe("EU Consent enforcement and event persistence", () => {
  it("refuses to record analytics events when consent cookie is not granted", async () => {
    const reqNoConsent = new NextRequest("http://localhost:3000/api/analytics/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventType: "page_view",
        anonSessionId: "anon-uuid-1234",
        path: "/gallery",
      }),
    });

    const res1 = await analyticsPost(reqNoConsent);
    expect(res1.status).toBe(202);
    expect(await res1.json()).toMatchObject({ consentRequired: true });

    const reqDenied = new NextRequest("http://localhost:3000/api/analytics/event", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        cookie: "citruslabs_consent=denied",
      },
      body: JSON.stringify({
        eventType: "page_view",
        anonSessionId: "anon-uuid-1234",
        path: "/gallery",
      }),
    });

    const res2 = await analyticsPost(reqDenied);
    expect(res2.status).toBe(202);
  });

  it("records sanitized non-PII events via recordAnalyticsEvent", async () => {
    const rows: any[] = [];
    const mockDb: any = {
      analyticsEvent: {
        create: async ({ data }: any) => {
          rows.push(data);
          return data;
        },
      },
    };

    await recordAnalyticsEvent({
      eventType: AnalyticsEventType.CHECKOUT_STARTED,
      anonSessionId: "anon-session-abc",
      path: "/checkout?email=hidden@example.com",
      attribution: {
        utmSource: "pinterest",
        utmMedium: "social",
        utmCampaign: "oil-drop",
        referrerDomain: "pinterest.com",
        landingPage: "/?utm_source=pinterest",
      },
      metadata: {
        tier: "PRO",
        email: "must-be-stripped@example.com",
        ip: "1.2.3.4",
      },
      db: mockDb,
    });

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      eventType: AnalyticsEventType.CHECKOUT_STARTED,
      anonSessionId: "anon-session-abc",
      path: "/checkout",
      utmSource: "pinterest",
      utmMedium: "social",
      utmCampaign: "oil-drop",
      referrerDomain: "pinterest.com",
      landingPage: "/",
      metadata: { tier: "PRO" },
    });
    expect(rows[0].metadata.email).toBeUndefined();
    expect(rows[0].metadata.ip).toBeUndefined();
  });
});
