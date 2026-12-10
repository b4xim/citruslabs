import { NextResponse } from "next/server";
import { prisma } from "./db";

export interface MaintenanceState {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  updatedBy: string | null;
  updatedAt: Date | null;
}

export const DEFAULT_MAINTENANCE_MESSAGE =
  "CitrusLabs is undergoing scheduled maintenance. Please check back shortly.";

export async function getSiteMaintenanceState(): Promise<MaintenanceState> {
  try {
    if (!prisma?.siteSettings) {
      return {
        maintenanceMode: false,
        maintenanceMessage: DEFAULT_MAINTENANCE_MESSAGE,
        updatedBy: null,
        updatedAt: null,
      };
    }
    const row = await prisma.siteSettings.findUnique({
      where: { id: "default" },
    });
    if (!row) {
      return {
        maintenanceMode: false,
        maintenanceMessage: DEFAULT_MAINTENANCE_MESSAGE,
        updatedBy: null,
        updatedAt: null,
      };
    }
    return {
      maintenanceMode: row.maintenanceMode,
      maintenanceMessage:
        row.maintenanceMessage.trim() || DEFAULT_MAINTENANCE_MESSAGE,
      updatedBy: row.updatedBy,
      updatedAt: row.updatedAt,
    };
  } catch {
    return {
      maintenanceMode: false,
      maintenanceMessage: DEFAULT_MAINTENANCE_MESSAGE,
      updatedBy: null,
      updatedAt: null,
    };
  }
}

export async function maintenanceJsonResponseIfActive(): Promise<NextResponse | null> {
  const state = await getSiteMaintenanceState();
  if (!state.maintenanceMode) return null;
  return NextResponse.json(
    { error: state.maintenanceMessage, maintenanceMode: true },
    { status: 503 }
  );
}

export interface HomepageMediaSettings {
  heroImageUrl: string | null;
  heroImageKey: string | null;
  showcaseWallpaperIds: string[];
}

export const DEFAULT_HERO_IMAGE_URL = "/images/hero-impasto.jpg";

export async function getHomepageMediaSettings(): Promise<HomepageMediaSettings> {
  try {
    if (!prisma?.siteSettings) {
      return {
        heroImageUrl: null,
        heroImageKey: null,
        showcaseWallpaperIds: [],
      };
    }
    const row = await prisma.siteSettings.findUnique({
      where: { id: "default" },
      select: {
        heroImageUrl: true,
        heroImageKey: true,
        showcaseWallpaperIds: true,
      },
    });
    if (!row) {
      return {
        heroImageUrl: null,
        heroImageKey: null,
        showcaseWallpaperIds: [],
      };
    }
    return {
      heroImageUrl: row.heroImageUrl ?? null,
      heroImageKey: row.heroImageKey ?? null,
      showcaseWallpaperIds: Array.isArray(row.showcaseWallpaperIds)
        ? row.showcaseWallpaperIds
        : [],
    };
  } catch {
    return {
      heroImageUrl: null,
      heroImageKey: null,
      showcaseWallpaperIds: [],
    };
  }
}

/**
 * Resolves up to `maxItems` published wallpapers for the homepage showcase,
 * honoring admin-curated `selectedIds` order first and backfilling with newest works.
 */
export function resolveHomepageShowcase<T extends { id: string }>(params: {
  wallpapers: T[];
  selectedIds: string[];
  maxItems?: number;
}): T[] {
  const limit = params.maxItems ?? 6;
  if (params.wallpapers.length === 0 || limit <= 0) return [];

  const byId = new Map(params.wallpapers.map((wp) => [wp.id, wp]));
  const picked: T[] = [];
  const seen = new Set<string>();

  for (const id of params.selectedIds) {
    if (picked.length >= limit) break;
    const match = byId.get(id);
    if (match && !seen.has(match.id)) {
      picked.push(match);
      seen.add(match.id);
    }
  }

  for (const wp of params.wallpapers) {
    if (picked.length >= limit) break;
    if (!seen.has(wp.id)) {
      picked.push(wp);
      seen.add(wp.id);
    }
  }

  return picked;
}

/**
 * Selects strictly FREE-tier published wallpapers for the complimentary sample pack preview grid.
 */
export function resolveFreeSampleWallpapers<T extends { tierRequired: string }>(
  wallpapers: T[],
  maxItems = 6
): T[] {
  if (maxItems <= 0) return [];
  return wallpapers
    .filter((wp) => wp.tierRequired === "FREE")
    .slice(0, maxItems);
}

/**
 * Selects published wallpapers marked mobile-only or carrying a dedicated mobile artwork.
 */
export function resolveMobileWallpapers<
  T extends { mobileOnly: boolean; mobilePreviewUrl?: string | null },
>(wallpapers: T[], maxItems = 6): T[] {
  if (maxItems <= 0) return [];
  return wallpapers
    .filter((wp) => wp.mobileOnly || Boolean(wp.mobilePreviewUrl))
    .slice(0, maxItems);
}

export const DEFAULT_OFFER_BADGE = "Earlybird Discount";
export const DEFAULT_OFFER_BANNER_TEXT =
  "Limited-Time Earlybird Offer — Save up to 40% on Starter & Pro Vault";

export interface OfferSettings {
  offerEnabled: boolean;
  offerBadge: string;
  offerBannerText: string;
  compareAt: {
    STARTER: { USD: number | null; INR: number | null };
    PRO: { USD: number | null; INR: number | null };
  };
  dismissKey: string;
}

export function computeDiscountPercent(
  compareAtMinor: number | null | undefined,
  actualMinor: number
): number | null {
  if (
    typeof compareAtMinor !== "number" ||
    !Number.isFinite(compareAtMinor) ||
    actualMinor <= 0 ||
    compareAtMinor <= actualMinor
  ) {
    return null;
  }
  const pct = Math.round(((compareAtMinor - actualMinor) / compareAtMinor) * 100);
  return pct > 0 ? pct : null;
}

export function getDefaultOfferSettings(): OfferSettings {
  return {
    offerEnabled: false,
    offerBadge: DEFAULT_OFFER_BADGE,
    offerBannerText: DEFAULT_OFFER_BANNER_TEXT,
    compareAt: {
      STARTER: { USD: null, INR: null },
      PRO: { USD: null, INR: null },
    },
    dismissKey: "default:0",
  };
}

export async function getOfferSettings(): Promise<OfferSettings> {
  try {
    if (!prisma?.siteSettings) {
      return getDefaultOfferSettings();
    }
    const row = await prisma.siteSettings.findUnique({
      where: { id: "default" },
      select: {
        offerEnabled: true,
        offerBadge: true,
        offerBannerText: true,
        offerStarterCompareUsd: true,
        offerProCompareUsd: true,
        offerStarterCompareInr: true,
        offerProCompareInr: true,
        updatedAt: true,
      },
    });
    if (!row) {
      return getDefaultOfferSettings();
    }
    const offerBannerText =
      row.offerBannerText?.trim() || DEFAULT_OFFER_BANNER_TEXT;
    const offerBadge = row.offerBadge?.trim() || DEFAULT_OFFER_BADGE;
    return {
      offerEnabled: Boolean(row.offerEnabled),
      offerBadge,
      offerBannerText,
      compareAt: {
        STARTER: {
          USD: row.offerStarterCompareUsd ?? null,
          INR: row.offerStarterCompareInr ?? null,
        },
        PRO: {
          USD: row.offerProCompareUsd ?? null,
          INR: row.offerProCompareInr ?? null,
        },
      },
      dismissKey: `${offerBannerText}:${row.updatedAt?.getTime() ?? 0}`,
    };
  } catch {
    return getDefaultOfferSettings();
  }
}
