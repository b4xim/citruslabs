"use client";

import {
  ANON_SESSION_STORAGE_KEY,
  ATTRIBUTION_STORAGE_KEY,
  ATTRIBUTION_TTL_MS,
  AttributionData,
  CONSENT_COOKIE_NAME,
  extractReferrerDomain,
  sanitizeLandingPath,
} from "./attribution";

export type ConsentChoice = "granted" | "denied" | "unset";

export function readConsentChoice(): ConsentChoice {
  if (typeof document === "undefined") return "unset";
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${CONSENT_COOKIE_NAME}=`));
  const val = match?.split("=")[1];
  if (val === "granted" || val === "denied") return val;
  return "unset";
}

export function writeConsentChoice(choice: "granted" | "denied"): void {
  if (typeof document === "undefined") return;
  const maxAge = 180 * 24 * 60 * 60; // 180 days
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE_NAME}=${choice}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;

  if (choice === "denied") {
    try {
      localStorage.removeItem(ATTRIBUTION_STORAGE_KEY);
      localStorage.removeItem(ANON_SESSION_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }
}

export function getOrCreateAnonSessionId(): string | null {
  if (typeof window === "undefined") return null;
  if (readConsentChoice() !== "granted") return null;

  try {
    const existing = localStorage.getItem(ANON_SESSION_STORAGE_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(ANON_SESSION_STORAGE_KEY, generated);
    return generated;
  } catch {
    return null;
  }
}

export function captureFirstTouchAttributionIfConsented(): AttributionData | null {
  if (typeof window === "undefined") return null;
  if (readConsentChoice() !== "granted") return null;

  try {
    const rawExisting = localStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    if (rawExisting) {
      const parsed = JSON.parse(rawExisting) as {
        expiresAt: number;
        data: AttributionData;
      };
      if (parsed.expiresAt > Date.now()) {
        return parsed.data;
      }
      localStorage.removeItem(ATTRIBUTION_STORAGE_KEY);
    }

    const urlParams = new URLSearchParams(window.location.search);
    const utmSource = urlParams.get("utm_source")?.trim().slice(0, 120) || undefined;
    const utmMedium = urlParams.get("utm_medium")?.trim().slice(0, 120) || undefined;
    const utmCampaign = urlParams.get("utm_campaign")?.trim().slice(0, 120) || undefined;
    const referrerDomain = extractReferrerDomain(
      document.referrer,
      window.location.hostname
    );
    const landingPage = sanitizeLandingPath(window.location.pathname);

    const data: AttributionData = {
      ...(utmSource ? { utmSource } : {}),
      ...(utmMedium ? { utmMedium } : {}),
      ...(utmCampaign ? { utmCampaign } : {}),
      ...(referrerDomain ? { referrerDomain } : {}),
      ...(landingPage ? { landingPage } : {}),
    };

    localStorage.setItem(
      ATTRIBUTION_STORAGE_KEY,
      JSON.stringify({
        expiresAt: Date.now() + ATTRIBUTION_TTL_MS,
        data,
      })
    );
    return data;
  } catch {
    return null;
  }
}

export function getStoredFirstTouchAttribution(): {
  anonSessionId?: string;
  attribution?: AttributionData;
} {
  if (typeof window === "undefined") return {};
  if (readConsentChoice() !== "granted") return {};
  const anonSessionId = getOrCreateAnonSessionId() ?? undefined;
  const attribution = captureFirstTouchAttributionIfConsented() ?? undefined;
  return { anonSessionId, attribution };
}

export async function trackClientEvent(params: {
  eventType: "page_view" | "signup" | "checkout_started" | "purchase" | "download";
  path: string;
  metadata?: Record<string, string>;
}): Promise<void> {
  if (typeof window === "undefined") return;
  if (readConsentChoice() !== "granted") return;

  const { anonSessionId, attribution } = getStoredFirstTouchAttribution();
  if (!anonSessionId) return;

  try {
    await fetch("/api/analytics/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventType: params.eventType,
        anonSessionId,
        path: params.path,
        attribution,
        metadata: params.metadata,
      }),
      keepalive: true,
    });
  } catch {
    // non-blocking analytics
  }
}
