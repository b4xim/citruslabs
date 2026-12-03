import { z } from "zod";

export const CONSENT_COOKIE_NAME = "citruslabs_consent";
export const ATTRIBUTION_STORAGE_KEY = "citruslabs_first_touch_v1";
export const ANON_SESSION_STORAGE_KEY = "citruslabs_anon_session_v1";
export const ATTRIBUTION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const cleanOptionalString = z
  .string()
  .trim()
  .max(120)
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined));

export const AttributionSchema = z.object({
  utmSource: cleanOptionalString,
  utmMedium: cleanOptionalString,
  utmCampaign: cleanOptionalString,
  referrerDomain: cleanOptionalString,
  landingPage: cleanOptionalString,
});

export type AttributionData = z.infer<typeof AttributionSchema>;

export function sanitizeLandingPath(rawPath: string | null | undefined): string | undefined {
  if (!rawPath) return undefined;
  const trimmed = rawPath.trim();
  const pathOnly = trimmed.split("?")[0].split("#")[0];
  if (!pathOnly.startsWith("/")) return undefined;
  return pathOnly.slice(0, 120);
}

export function extractReferrerDomain(
  rawReferrer: string | null | undefined,
  currentHostname?: string | null
): string | undefined {
  if (!rawReferrer) return undefined;
  try {
    const parsed = new URL(rawReferrer);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return undefined;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (!hostname) return undefined;
    if (currentHostname && hostname === currentHostname.toLowerCase()) {
      return undefined;
    }
    return hostname.slice(0, 120);
  } catch {
    return undefined;
  }
}

const ALLOWED_METADATA_KEYS = new Set([
  "tier",
  "currency",
  "provider",
  "category",
  "deviceType",
  "deliveryMethod",
]);

/**
 * Strips any unrecognized keys so PII (email, IP, userId, name) can never enter
 * analytics tables even if a caller passes extra fields.
 */
export function sanitizeAnalyticsMetadata(
  raw: Record<string, unknown> | null | undefined
): Record<string, string> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const clean: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (!ALLOWED_METADATA_KEYS.has(key)) continue;
    if (typeof val === "string" || typeof val === "number") {
      clean[key] = String(val).slice(0, 64);
    }
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}
