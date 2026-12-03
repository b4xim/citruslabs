import { MembershipTier, WallpaperTier } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  canAccessWallpaperTier,
  resolveHighestActiveTier,
} from "@/lib/auth/entitlements";

describe("Entitlement resolution and tier access control", () => {
  it("resolves highest non-revoked tier cleanly (PRO > STARTER > FREE)", () => {
    expect(resolveHighestActiveTier([])).toBe("FREE");
    expect(
      resolveHighestActiveTier([{ tier: MembershipTier.STARTER, revokedAt: null }])
    ).toBe("STARTER");
    expect(
      resolveHighestActiveTier([
        { tier: MembershipTier.STARTER, revokedAt: null },
        { tier: MembershipTier.PRO, revokedAt: null },
      ])
    ).toBe("PRO");
    expect(
      resolveHighestActiveTier([
        { tier: MembershipTier.PRO, revokedAt: new Date() },
        { tier: MembershipTier.STARTER, revokedAt: null },
      ])
    ).toBe("STARTER");
    expect(
      resolveHighestActiveTier([
        { tier: MembershipTier.PRO, revokedAt: new Date() },
      ])
    ).toBe("FREE");
  });

  it("enforces server-side wallpaper access across FREE, STARTER, and PRO", () => {
    expect(
      canAccessWallpaperTier({ userTier: "FREE", requiredTier: WallpaperTier.FREE })
    ).toBe(true);
    expect(
      canAccessWallpaperTier({ userTier: "FREE", requiredTier: WallpaperTier.STARTER })
    ).toBe(false);
    expect(
      canAccessWallpaperTier({ userTier: "FREE", requiredTier: WallpaperTier.PRO })
    ).toBe(false);

    expect(
      canAccessWallpaperTier({ userTier: "STARTER", requiredTier: WallpaperTier.FREE })
    ).toBe(true);
    expect(
      canAccessWallpaperTier({ userTier: "STARTER", requiredTier: WallpaperTier.STARTER })
    ).toBe(true);
    expect(
      canAccessWallpaperTier({ userTier: "STARTER", requiredTier: WallpaperTier.PRO })
    ).toBe(false);

    expect(
      canAccessWallpaperTier({ userTier: "PRO", requiredTier: WallpaperTier.FREE })
    ).toBe(true);
    expect(
      canAccessWallpaperTier({ userTier: "PRO", requiredTier: WallpaperTier.STARTER })
    ).toBe(true);
    expect(
      canAccessWallpaperTier({ userTier: "PRO", requiredTier: WallpaperTier.PRO })
    ).toBe(true);
  });
});
