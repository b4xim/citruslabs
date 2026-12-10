import { AdminRole } from "@prisma/client";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { POST as maintenancePost } from "@/app/api/admin/settings/maintenance/route";
import { POST as passwordPost } from "@/app/api/admin/settings/password/route";
import { PATCH as userPatch } from "@/app/api/admin/settings/users/[id]/route";
import { POST as usersPost } from "@/app/api/admin/settings/users/route";
import {
  PATCH as homepagePatch,
  POST as homepagePost,
} from "@/app/api/admin/settings/homepage/route";
import { POST as offerPost } from "@/app/api/admin/settings/offer/route";
import {
  hashAdminPassword,
  verifyConfiguredAdminPassword,
} from "@/lib/admin/auth";
import { prisma } from "@/lib/db";
import {
  computeDiscountPercent,
  HOMEPAGE_CATEGORY_HIDDEN_VALUE,
  resolveFreeSampleWallpapers,
  resolveHomepageCategorySections,
  resolveHomepageShowcase,
  resolveMobileWallpapers,
} from "@/lib/settings";

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) =>
      name === "citruslabs_admin_session"
        ? { value: "mock-admin-session-token" }
        : undefined,
  })),
  headers: vi.fn(async () => new Headers()),
}));

describe("Admin settings passwords, RBAC, and maintenance mode", () => {
  it("hashes and verifies per-admin scrypt passwords securely", () => {
    const hash = hashAdminPassword("MyStrongAdminPass!9");
    expect(hash.startsWith("scrypt:")).toBe(true);
    expect(verifyConfiguredAdminPassword("MyStrongAdminPass!9", hash)).toBe(
      true
    );
    expect(verifyConfiguredAdminPassword("WrongPass", hash)).toBe(false);
  });

  it("returns 404 on settings endpoints when called from public host or unauthenticated", async () => {
    process.env.ADMIN_HOST = "admin.citruslabs.com";

    const publicPost = (path: string, body = "{}") =>
      new NextRequest(`https://citruslabs.com${path}`, {
        method: "POST",
        headers: {
          host: "citruslabs.com",
          "content-type": "application/json",
        },
        body,
      });

    expect(
      (
        await maintenancePost(
          publicPost(
            "/api/admin/settings/maintenance",
            '{"maintenanceMode":true}'
          )
        )
      ).status
    ).toBe(404);
    expect(
      (
        await passwordPost(
          publicPost(
            "/api/admin/settings/password",
            '{"currentPassword":"a","newPassword":"abcdefgh"}'
          )
        )
      ).status
    ).toBe(404);
    expect(
      (
        await usersPost(
          publicPost(
            "/api/admin/settings/users",
            '{"email":"x@y.com","username":"xy","password":"password123"}'
          )
        )
      ).status
    ).toBe(404);
    expect(
      (
        await userPatch(
          new NextRequest("https://citruslabs.com/api/admin/settings/users/u1", {
            method: "PATCH",
            headers: {
              host: "citruslabs.com",
              "content-type": "application/json",
            },
            body: '{"action":"reset_totp"}',
          }),
          { params: Promise.resolve({ id: "u1" }) }
        )
      ).status
    ).toBe(404);
  });

  it("blocks non-SUPERADMIN callers with 403 on maintenance and admin-user endpoints", async () => {
    process.env.ADMIN_HOST = "admin.citruslabs.com";
    const spy = vi
      .spyOn(prisma.adminSession, "findUnique")
      .mockResolvedValue({
        id: "sess_1",
        adminUserId: "adm_1",
        sessionToken: "hashed",
        totpVerified: true,
        ip: "127.0.0.1",
        expires: new Date(Date.now() + 60 * 60 * 1000),
        createdAt: new Date(),
        adminUser: {
          id: "adm_1",
          email: "ops@citruslabs.co",
          username: "ops",
          passwordHash: "scrypt:abc:def",
          role: AdminRole.ADMIN,
          isActive: true,
          totpSecretEncrypted: null,
          totpEnabled: true,
          failedAttempts: 0,
          lockedUntil: null,
          lastLoginAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      } as never);

    try {
      const adminReq = (path: string, method = "POST", body = "{}") =>
        new NextRequest(`https://admin.citruslabs.com${path}`, {
          method,
          headers: {
            host: "admin.citruslabs.com",
            "content-type": "application/json",
          },
          body,
        });

      const resMaint = await maintenancePost(
        adminReq("/api/admin/settings/maintenance", "POST", '{"maintenanceMode":true}')
      );
      expect(resMaint.status).toBe(403);

      const resCreate = await usersPost(
        adminReq(
          "/api/admin/settings/users",
          "POST",
          '{"email":"new@citruslabs.co","username":"newadmin","password":"password123"}'
        )
      );
      expect(resCreate.status).toBe(403);

      const resPatch = await userPatch(
        adminReq("/api/admin/settings/users/u2", "PATCH", '{"action":"reset_totp"}'),
        { params: Promise.resolve({ id: "u2" }) }
      );
      expect(resPatch.status).toBe(403);
    } finally {
      spy.mockRestore();
    }
  });

  it("resolves pinned homepage showcase wallpapers in order and ignores missing IDs", () => {
    const wallpapers = [
      { id: "w1" },
      { id: "w2" },
      { id: "w3" },
      { id: "w4" },
      { id: "w5" },
      { id: "w6" },
      { id: "w7" },
    ];

    expect(
      resolveHomepageShowcase({
        wallpapers,
        selectedIds: ["w5", "missing", "w2", "w5"],
      }).map((w) => w.id)
    ).toEqual(["w5", "w2", "w1", "w3", "w4", "w6"]);

    expect(
      resolveHomepageShowcase({
        wallpapers: [],
        selectedIds: ["w1"],
      })
    ).toEqual([]);

    const mixedTiers = [
      { id: "p1", tierRequired: "PRO" },
      { id: "f1", tierRequired: "FREE" },
      { id: "s1", tierRequired: "STARTER" },
      { id: "f2", tierRequired: "FREE" },
    ];
    expect(resolveFreeSampleWallpapers(mixedTiers, 6).map((w) => w.id)).toEqual([
      "f1",
      "f2",
    ]);

    expect(
      resolveMobileWallpapers(
        [
          { id: "d1", mobileOnly: false, mobilePreviewUrl: null },
          { id: "m1", mobileOnly: true, mobilePreviewUrl: null },
          { id: "dual1", mobileOnly: false, mobilePreviewUrl: "/api/media/previews/dual-mobile.webp" },
        ],
        6
      ).map((w) => w.id)
    ).toEqual(["m1", "dual1"]);
  });

  it("protects /api/admin/settings/homepage and validates pinned wallpaper IDs", async () => {
    process.env.ADMIN_HOST = "admin.citruslabs.com";

    const publicReq = new NextRequest(
      "https://citruslabs.com/api/admin/settings/homepage",
      {
        method: "PATCH",
        headers: { host: "citruslabs.com", "content-type": "application/json" },
        body: '{"action":"reset_hero"}',
      }
    );
    expect((await homepagePatch(publicReq)).status).toBe(404);
    expect((await homepagePost(publicReq)).status).toBe(404);

    const sessionSpy = vi
      .spyOn(prisma.adminSession, "findUnique")
      .mockResolvedValue({
        id: "sess_1",
        adminUserId: "adm_1",
        sessionToken: "hashed",
        totpVerified: true,
        ip: "127.0.0.1",
        expires: new Date(Date.now() + 60 * 60 * 1000),
        createdAt: new Date(),
        adminUser: {
          id: "adm_1",
          email: "ops@citruslabs.co",
          username: "ops",
          passwordHash: "scrypt:abc:def",
          role: AdminRole.ADMIN,
          isActive: true,
          totpSecretEncrypted: null,
          totpEnabled: true,
          failedAttempts: 0,
          lockedUntil: null,
          lastLoginAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      } as never);

    const findManySpy = vi
      .spyOn(prisma.wallpaper, "findMany")
      .mockResolvedValue([{ id: "wp_1" }] as never);

    try {
      const badRes = await homepagePatch(
        new NextRequest("https://admin.citruslabs.com/api/admin/settings/homepage", {
          method: "PATCH",
          headers: {
            host: "admin.citruslabs.com",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            action: "set_showcase",
            wallpaperIds: ["wp_1", "wp_unpublished"],
          }),
        })
      );
      expect(badRes.status).toBe(400);
    } finally {
      sessionSpy.mockRestore();
      findManySpy.mockRestore();
    }
  });

  it("computes promo discount percentages safely and protects /api/admin/settings/offer", async () => {
    expect(computeDiscountPercent(1500, 900)).toBe(40);
    expect(computeDiscountPercent(3900, 2400)).toBe(38);
    expect(computeDiscountPercent(900, 900)).toBeNull();
    expect(computeDiscountPercent(700, 900)).toBeNull();
    expect(computeDiscountPercent(null, 900)).toBeNull();

    process.env.ADMIN_HOST = "admin.citruslabs.com";
    const publicReq = new NextRequest(
      "https://citruslabs.com/api/admin/settings/offer",
      {
        method: "POST",
        headers: { host: "citruslabs.com", "content-type": "application/json" },
        body: JSON.stringify({
          offerEnabled: true,
          starterCompareUsd: 1500,
          proCompareUsd: 3900,
          starterCompareInr: 79900,
          proCompareInr: 249900,
        }),
      }
    );
    expect((await offerPost(publicReq)).status).toBe(404);
  });

  it("resolves 2 homepage category sections with device-aware previews and validates category slots", async () => {
    const categories = [
      { id: "cat_oil", name: "Oil Studies", slug: "oil-studies", description: "Oil", wallpaperCount: 3 },
      { id: "cat_sea", name: "Coastal", slug: "coastal", description: "Sea", wallpaperCount: 2 },
      { id: "cat_sky", name: "Alpine Sky", slug: "alpine-sky", description: "Sky", wallpaperCount: 2 },
    ];
    const wallpapers = [
      {
        id: "oil_desktop_only",
        mobileOnly: false,
        mobilePreviewUrl: null,
        category: { slug: "oil-studies" },
      },
      {
        id: "oil_dual",
        mobileOnly: false,
        mobilePreviewUrl: "/api/media/oil-dual-mobile.jpg",
        category: { slug: "oil-studies" },
      },
      {
        id: "oil_mobile_only",
        mobileOnly: true,
        mobilePreviewUrl: "/api/media/oil-mobile.jpg",
        category: { slug: "oil-studies" },
      },
      {
        id: "sea_desktop",
        mobileOnly: false,
        mobilePreviewUrl: "/api/media/sea-mobile.jpg",
        category: { slug: "coastal" },
        categories: [{ slug: "coastal" }, { slug: "alpine-sky" }],
      },
      {
        id: "sky_desktop",
        mobileOnly: false,
        mobilePreviewUrl: null,
        category: { slug: "alpine-sky" },
      },
    ];

    // Auto mode selects first two categories with wallpapers
    const autoSections = resolveHomepageCategorySections({
      categories,
      wallpapers,
      selectedSlugs: [],
      maxPerSection: 6,
    });
    expect(autoSections.map((s) => s.category.slug)).toEqual(["oil-studies", "coastal"]);
    expect(autoSections[0].desktopItems.map((w) => w.id)).toEqual([
      "oil_desktop_only",
      "oil_dual",
    ]);
    expect(autoSections[0].mobileItems.map((w) => w.id)).toEqual([
      "oil_dual",
      "oil_mobile_only",
      "oil_desktop_only",
    ]);

    // Explicit selection + hidden second slot (includes wallpapers linked via additional categories)
    const customSections = resolveHomepageCategorySections({
      categories,
      wallpapers,
      selectedSlugs: ["alpine-sky", HOMEPAGE_CATEGORY_HIDDEN_VALUE],
      maxPerSection: 6,
    });
    expect(customSections.map((s) => s.category.slug)).toEqual(["alpine-sky"]);
    expect(customSections[0].desktopItems.map((w) => w.id)).toEqual([
      "sea_desktop",
      "sky_desktop",
    ]);

    process.env.ADMIN_HOST = "admin.citruslabs.com";
    const sessionSpy = vi
      .spyOn(prisma.adminSession, "findUnique")
      .mockResolvedValue({
        id: "sess_1",
        adminUserId: "adm_1",
        sessionToken: "hashed",
        totpVerified: true,
        ip: "127.0.0.1",
        expires: new Date(Date.now() + 60 * 60 * 1000),
        createdAt: new Date(),
        adminUser: {
          id: "adm_1",
          email: "ops@citruslabs.co",
          username: "ops",
          passwordHash: "scrypt:abc:def",
          role: AdminRole.ADMIN,
          isActive: true,
          totpSecretEncrypted: null,
          totpEnabled: true,
          failedAttempts: 0,
          lockedUntil: null,
          lastLoginAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      } as never);
    const catFindManySpy = vi
      .spyOn(prisma.category, "findMany")
      .mockResolvedValue([{ slug: "oil-studies" }] as never);

    try {
      const dupRes = await homepagePatch(
        new NextRequest("https://admin.citruslabs.com/api/admin/settings/homepage", {
          method: "PATCH",
          headers: {
            host: "admin.citruslabs.com",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            action: "set_categories",
            categorySlugs: ["oil-studies", "oil-studies"],
          }),
        })
      );
      expect(dupRes.status).toBe(400);

      const missingRes = await homepagePatch(
        new NextRequest("https://admin.citruslabs.com/api/admin/settings/homepage", {
          method: "PATCH",
          headers: {
            host: "admin.citruslabs.com",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            action: "set_categories",
            categorySlugs: ["oil-studies", "nonexistent-slug"],
          }),
        })
      );
      expect(missingRes.status).toBe(400);
    } finally {
      sessionSpy.mockRestore();
      catFindManySpy.mockRestore();
    }
  });
});
