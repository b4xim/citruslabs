import { MembershipTier, WallpaperTier } from "@prisma/client";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { POST as downloadRequestPost } from "@/app/api/downloads/request/route";
import {
  canAccessWallpaperTier,
  resolveHighestActiveTier,
} from "@/lib/auth/entitlements";

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: () => undefined,
  })),
}));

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

  it("rejects anonymous download requests with 401 even for free sample files", async () => {
    const req = new NextRequest("https://citruslabs.example/api/downloads/request", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fileId: "file_free_sample" }),
    });

    const res = await downloadRequestPost(req);
    expect(res.status).toBe(401);
  });
});
