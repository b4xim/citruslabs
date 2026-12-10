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
  homepageCategorySlugs: string[];
}

export const DEFAULT_HERO_IMAGE_URL = "/images/hero-impasto.jpg";
export const HOMEPAGE_CATEGORY_HIDDEN_VALUE = "__none__";

export async function getHomepageMediaSettings(): Promise<HomepageMediaSettings> {
  try {
    if (!prisma?.siteSettings) {
      return {
        heroImageUrl: null,
        heroImageKey: null,
        showcaseWallpaperIds: [],
        homepageCategorySlugs: [],
      };
    }
    const row = await prisma.siteSettings.findUnique({
      where: { id: "default" },
      select: {
        heroImageUrl: true,
        heroImageKey: true,
        showcaseWallpaperIds: true,
        homepageCategorySlugs: true,
      },
    });
    if (!row) {
      return {
        heroImageUrl: null,
        heroImageKey: null,
        showcaseWallpaperIds: [],
        homepageCategorySlugs: [],
      };
    }
    return {
      heroImageUrl: row.heroImageUrl ?? null,
      heroImageKey: row.heroImageKey ?? null,
      showcaseWallpaperIds: Array.isArray(row.showcaseWallpaperIds)
        ? row.showcaseWallpaperIds
        : [],
      homepageCategorySlugs: Array.isArray(row.homepageCategorySlugs)
        ? row.homepageCategorySlugs
        : [],
    };
  } catch {
    return {
      heroImageUrl: null,
      heroImageKey: null,
      showcaseWallpaperIds: [],
      homepageCategorySlugs: [],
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

export interface CategorySectionCategoryMeta {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
}

export interface ResolvedCategorySection<T> {
  category: CategorySectionCategoryMeta;
  desktopItems: T[];
  mobileItems: T[];
}

/**
 * Resolves up to 2 category sections for the homepage.
 * Explicit `selectedSlugs` entries (`[slot1, slot2]`) are honored in order;
 * blank entries auto-pick the next available category with published wallpapers;
 * `"__none__"` hides that slot.
 */
export function resolveHomepageCategorySections<
  T extends {
    id: string;
    mobileOnly: boolean;
    mobilePreviewUrl?: string | null;
    category: { slug: string };
    categories?: { slug: string }[];
  },
>(params: {
  categories: CategorySectionCategoryMeta[];
  wallpapers: T[];
  selectedSlugs: string[];
  maxPerSection?: number;
}): ResolvedCategorySection<T>[] {
  const maxItems = params.maxPerSection ?? 6;
  if (params.categories.length === 0 || params.wallpapers.length === 0 || maxItems <= 0) {
    return [];
  }

  const bySlug = new Map<string, T[]>();
  for (const wp of params.wallpapers) {
    const slugs = new Set<string>([
      wp.category.slug,
      ...(wp.categories?.map((c) => c.slug) ?? []),
    ]);
    for (const slug of slugs) {
      const list = bySlug.get(slug) ?? [];
      list.push(wp);
      bySlug.set(slug, list);
    }
  }

  const catBySlug = new Map(params.categories.map((c) => [c.slug, c]));
  const slots = [
    params.selectedSlugs[0]?.trim() ?? "",
    params.selectedSlugs[1]?.trim() ?? "",
  ];

  const chosen: CategorySectionCategoryMeta[] = [];
  const usedSlugs = new Set<string>();

  for (const slot of slots) {
    if (slot === HOMEPAGE_CATEGORY_HIDDEN_VALUE) {
      continue;
    }

    if (slot) {
      const explicitCat = catBySlug.get(slot);
      const explicitItems = bySlug.get(slot) ?? [];
      if (explicitCat && explicitItems.length > 0 && !usedSlugs.has(explicitCat.slug)) {
        chosen.push(explicitCat);
        usedSlugs.add(explicitCat.slug);
        continue;
      }
    }

    // Auto-fill slot with the next category that has published wallpapers
    const nextAuto = params.categories.find(
      (cat) => !usedSlugs.has(cat.slug) && (bySlug.get(cat.slug)?.length ?? 0) > 0
    );
    if (nextAuto) {
      chosen.push(nextAuto);
      usedSlugs.add(nextAuto.slug);
    }
  }

  return chosen.map((category) => {
    const items = bySlug.get(category.slug) ?? [];

    // Desktop prefers non-mobileOnly artworks first, then falls back cleanly
    const desktopPrimary = items.filter((w) => !w.mobileOnly);
    const desktopItems = (
      desktopPrimary.length > 0 ? desktopPrimary : items
    ).slice(0, maxItems);

    // Mobile prefers mobile-specific / dual-mobile artworks first, then falls back cleanly
    const mobilePrimary = items.filter(
      (w) => w.mobileOnly || Boolean(w.mobilePreviewUrl)
    );
    const mobileItems = (
      mobilePrimary.length > 0
        ? [...mobilePrimary, ...items.filter((w) => !mobilePrimary.includes(w))]
        : items
    ).slice(0, maxItems);

    return { category, desktopItems, mobileItems };
  });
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
