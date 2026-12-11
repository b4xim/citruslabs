import { AdminRole, MembershipTier } from "@prisma/client";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as exportUsersCsv } from "@/app/api/admin/users/export/route";
import { registerUserWithEmail } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import {
  parseContactNameParts,
  syncResendAudienceContact,
} from "@/lib/email/audience";

const originalEnv = { ...process.env };

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) =>
      name === "citruslabs_admin_session"
        ? { value: "mock-admin-session-token" }
        : undefined,
  })),
  headers: vi.fn(async () => new Headers()),
}));

afterEach(() => {
  vi.restoreAllMocks();
  process.env = { ...originalEnv };
});

describe("Promotional email opt-in, Resend Audience sync, and CSV export", () => {
  it("splits full names and syncs contacts to Resend Audience safely", async () => {
    expect(parseContactNameParts("Basim Ahamed")).toEqual({
      firstName: "Basim",
      lastName: "Ahamed",
    });
    expect(parseContactNameParts("Maya")).toEqual({ firstName: "Maya" });
    expect(parseContactNameParts("  ")).toEqual({});

    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_AUDIENCE_ID;
    const skipped = await syncResendAudienceContact({
      email: "user@example.com",
      subscribed: true,
      fetchFn: vi.fn() as unknown as typeof fetch,
    });
    expect(skipped).toEqual({ synced: false, reason: "not_configured" });

    process.env.RESEND_API_KEY = "re_test_123";
    process.env.RESEND_AUDIENCE_ID = "aud_test_456";
    const mockFetch = vi.fn(
      async () => new Response(JSON.stringify({ id: "cnt_1" }), { status: 200 })
    ) as unknown as typeof fetch;

    const synced = await syncResendAudienceContact({
      email: "  Fan@Example.com ",
      name: "Basim Ahamed",
      subscribed: true,
      fetchFn: mockFetch,
    });
    expect(synced).toEqual({ synced: true, status: 200 });
    expect(mockFetch).toHaveBeenCalledWith(
      "https://api.resend.com/audiences/aud_test_456/contacts",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          email: "fan@example.com",
          first_name: "Basim",
          last_name: "Ahamed",
          unsubscribed: false,
        }),
      })
    );

    const errFetch = vi.fn(
      async () => new Response("rate limited", { status: 429 })
    ) as unknown as typeof fetch;
    const failed = await syncResendAudienceContact({
      email: "fan@example.com",
      subscribed: false,
      fetchFn: errFetch,
    });
    expect(failed).toEqual({ synced: false, reason: "http_error", status: 429 });
  });

  it("records marketingOptIn during email registration", async () => {
    vi.spyOn(prisma.session, "create").mockResolvedValue({} as never);
    vi.spyOn(prisma.user, "findUnique").mockResolvedValueOnce(null);
    const createSpy = vi
      .spyOn(prisma.user, "create")
      .mockResolvedValueOnce({ id: "usr_opt" } as never);

    const res = await registerUserWithEmail({
      email: "optin@example.com",
      password: "Password123!",
      name: "Opt User",
      marketingOptIn: true,
    });
    expect(res.ok).toBe(true);
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: "optin@example.com",
          marketingOptIn: true,
          marketingOptInAt: expect.any(Date),
        }),
      })
    );
  });

  it("protects admin CSV export and filters free opted-in subscribers cleanly", async () => {
    process.env.ADMIN_HOST = "admin.citruslabs.com";

    const publicReq = new NextRequest(
      "https://citruslabs.com/api/admin/users/export",
      { headers: { host: "citruslabs.com" } }
    );
    expect((await exportUsersCsv(publicReq)).status).toBe(404);

    vi.spyOn(prisma.adminSession, "findUnique").mockResolvedValue({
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

    vi.spyOn(prisma.user, "findMany").mockResolvedValue([
      {
        id: "u_free",
        email: "free@example.com",
        name: "=CMD()",
        marketingOptIn: true,
        marketingOptInAt: new Date("2026-12-10T00:00:00Z"),
        createdAt: new Date("2026-12-10T00:00:00Z"),
        entitlements: [],
        _count: { orders: 0 },
      },
      {
        id: "u_pro",
        email: "pro@example.com",
        name: "Pro Member",
        marketingOptIn: true,
        marketingOptInAt: new Date("2026-12-10T00:00:00Z"),
        createdAt: new Date("2026-12-09T00:00:00Z"),
        entitlements: [{ tier: MembershipTier.PRO, revokedAt: null }],
        _count: { orders: 1 },
      },
    ] as never);
    vi.spyOn(prisma.adminAuditLog, "create").mockResolvedValue({} as never);

    const adminReq = new NextRequest(
      "https://admin.citruslabs.com/api/admin/users/export?scope=free_opted_in",
      { headers: { host: "admin.citruslabs.com" } }
    );
    const res = await exportUsersCsv(adminReq);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toContain(
      "citruslabs-free-subscribers.csv"
    );
    const csv = await res.text();
    expect(csv).toContain("free@example.com");
    expect(csv).toContain("'=CMD()");
    expect(csv).not.toContain("pro@example.com");
  });
});
