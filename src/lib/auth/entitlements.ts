import { Entitlement, MembershipTier, WallpaperTier } from "@prisma/client";

export type EffectiveUserTier = "FREE" | "STARTER" | "PRO";

/**
 * Resolves the highest non-revoked membership tier for a user.
 * PRO > STARTER > FREE.
 */
export function resolveHighestActiveTier(
  entitlements: Array<Pick<Entitlement, "tier" | "revokedAt">>
): EffectiveUserTier {
  let highest: EffectiveUserTier = "FREE";

  for (const ent of entitlements) {
    if (ent.revokedAt !== null) continue;
    if (ent.tier === MembershipTier.PRO) return "PRO";
    if (ent.tier === MembershipTier.STARTER) highest = "STARTER";
  }

  return highest;
}

const TIER_RANK: Record<EffectiveUserTier | WallpaperTier, number> = {
  FREE: 0,
  STARTER: 1,
  PRO: 2,
};

/**
 * Server-side entitlement check enforcing FREE <= STARTER <= PRO access.
 */
export function canAccessWallpaperTier(params: {
  userTier: EffectiveUserTier;
  requiredTier: WallpaperTier;
}): boolean {
  return TIER_RANK[params.userTier] >= TIER_RANK[params.requiredTier];
}
