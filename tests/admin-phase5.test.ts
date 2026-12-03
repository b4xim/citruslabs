import { MembershipTier, OrderStatus, PaymentProvider } from "@prisma/client";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as adminLoginPost } from "@/app/api/admin/auth/login/route";
import { POST as adminTotpPost } from "@/app/api/admin/auth/totp/route";
import { POST as markRefundedPost } from "@/app/api/admin/orders/[id]/mark-refunded/route";
import { POST as resendEmailPost } from "@/app/api/admin/orders/[id]/resend-email/route";
import { GET as salesExportGet } from "@/app/api/admin/sales/export/route";
import { POST as manualEntitlementPost } from "@/app/api/admin/users/[id]/entitlement/route";
import { POST as publishTogglePost } from "@/app/api/admin/wallpapers/[id]/publish/route";
import { PATCH as wallpaperPatch } from "@/app/api/admin/wallpapers/[id]/route";
import { POST as wallpaperUploadPost } from "@/app/api/admin/wallpapers/route";
import { POST as webhookReplayPost } from "@/app/api/admin/webhooks/[id]/replay/route";
import {
  adminManualEntitlementAction,
  adminMarkOrderRefundedAction,
  adminResendOrderEmailAction,
} from "@/lib/admin/actions";

describe("Every admin API endpoint returns 404 to non-admins and enforces TOTP", () => {
  it("returns 404 across all admin endpoints when accessed from non-admin host or without verified TOTP session", async () => {
    process.env.ADMIN_HOST = "admin.citruslabs.com";

    // Public host requests must all receive 404
    const publicReq = (path: string, method = "POST", body = "{}") =>
      new NextRequest(`https://citruslabs.com${path}`, {
        method,
        headers: {
          host: "citruslabs.com",
          "content-type": "application/json",
        },
        ...(method === "POST" ? { body } : {}),
      });

    expect((await adminLoginPost(publicReq("/api/admin/auth/login", "POST", '{"userId":"admin","password":"pw"}'))).status).toBe(404);
    expect((await adminTotpPost(publicReq("/api/admin/auth/totp", "POST", '{"code":"123456"}'))).status).toBe(404);
    expect((await salesExportGet(publicReq("/api/admin/sales/export", "GET"))).status).toBe(404);
    expect((await webhookReplayPost(publicReq("/api/admin/webhooks/w1/replay"), { params: Promise.resolve({ id: "w1" }) })).status).toBe(404);
    expect((await publishTogglePost(publicReq("/api/admin/wallpapers/wp1/publish", "POST", '{"published":true}'), { params: Promise.resolve({ id: "wp1" }) })).status).toBe(404);
    expect((await wallpaperUploadPost(publicReq("/api/admin/wallpapers", "POST", "{}"))).status).toBe(404);
    expect((await wallpaperPatch(new NextRequest("https://citruslabs.com/api/admin/wallpapers/wp1", { method: "PATCH", headers: { host: "citruslabs.com" } }), { params: Promise.resolve({ id: "wp1" }) })).status).toBe(404);
    expect((await manualEntitlementPost(publicReq("/api/admin/users/u1/entitlement", "POST", '{"action":"grant","tier":"PRO"}'), { params: Promise.resolve({ id: "u1" }) })).status).toBe(404);
    expect((await resendEmailPost(publicReq("/api/admin/orders/o1/resend-email"), { params: Promise.resolve({ id: "o1" }) })).status).toBe(404);
    expect((await markRefundedPost(publicReq("/api/admin/orders/o1/mark-refunded"), { params: Promise.resolve({ id: "o1" }) })).status).toBe(404);

    // Even on ADMIN_HOST, unauthenticated / non-TOTP-verified callers receive 404 on protected APIs
    const adminHostNoSessionReq = (path: string, method = "POST", body = "{}") =>
      new NextRequest(`https://admin.citruslabs.com${path}`, {
        method,
        headers: {
          host: "admin.citruslabs.com",
          "content-type": "application/json",
        },
        ...(method === "POST" ? { body } : {}),
      });

    expect((await salesExportGet(adminHostNoSessionReq("/api/admin/sales/export", "GET"))).status).toBe(404);
    expect((await manualEntitlementPost(adminHostNoSessionReq("/api/admin/users/u1/entitlement", "POST", '{"action":"grant","tier":"PRO"}'), { params: Promise.resolve({ id: "u1" }) })).status).toBe(404);
    expect((await markRefundedPost(adminHostNoSessionReq("/api/admin/orders/o1/mark-refunded"), { params: Promise.resolve({ id: "o1" }) })).status).toBe(404);
  });
});

describe("Audited admin actions write to admin_audit_log", () => {
  it("logs manual entitlement grant/revoke, resend email, and mark order refunded", async () => {
    const auditLogs: any[] = [];
    const users = new Map<string, any>([
      ["u1", { id: "u1", email: "member@example.com" }],
    ]);
    const entitlements = new Map<string, any>();
    const orders = new Map<string, any>([
      [
        "ord_1",
        {
          id: "ord_1",
          userId: "u1",
          customerEmail: "member@example.com",
          provider: PaymentProvider.DODO,
          tier: MembershipTier.PRO,
          amount: 2400,
          currency: "USD",
          status: OrderStatus.PAID,
        },
      ],
    ]);

    const mockDb: any = {
      $transaction: async (fn: any) => fn(mockDb),
      user: {
        findUnique: async ({ where }: any) => users.get(where.id) ?? null,
      },
      entitlement: {
        findUnique: async ({ where }: any) =>
          entitlements.get(`${where.userId_tier.userId}:${where.userId_tier.tier}`) ?? null,
        create: async ({ data }: any) => {
          const row = { id: "ent_1", revokedAt: null, flaggedForReview: false, ...data };
          entitlements.set(`${data.userId}:${data.tier}`, row);
          return row;
        },
        update: async ({ where, data }: any) => {
          for (const [k, v] of entitlements.entries()) {
            if (v.id === where.id) {
              const updated = { ...v, ...data };
              entitlements.set(k, updated);
              return updated;
            }
          }
          throw new Error("Entitlement not found");
        },
      },
      order: {
        findUnique: async ({ where }: any) => orders.get(where.id) ?? null,
        update: async ({ where, data }: any) => {
          const updated = { ...orders.get(where.id), ...data };
          orders.set(where.id, updated);
          return updated;
        },
      },
      adminAuditLog: {
        create: async ({ data }: any) => {
          auditLogs.push(data);
          return data;
        },
      },
    };

    await adminManualEntitlementAction({
      adminEmail: "ops@citruslabs.com",
      userId: "u1",
      action: "grant",
      tier: MembershipTier.PRO,
      reason: "VIP comp",
      ip: "127.0.0.1",
      db: mockDb,
    });

    await adminManualEntitlementAction({
      adminEmail: "ops@citruslabs.com",
      userId: "u1",
      action: "revoke",
      tier: MembershipTier.PRO,
      reason: "Test revoke",
      ip: "127.0.0.1",
      db: mockDb,
    });

    let emailSentCount = 0;
    await adminResendOrderEmailAction({
      adminEmail: "ops@citruslabs.com",
      orderId: "ord_1",
      ip: "127.0.0.1",
      db: mockDb,
      sendEmailFn: async () => {
        emailSentCount += 1;
        return { sent: true, provider: "console" };
      },
    });

    await adminMarkOrderRefundedAction({
      adminEmail: "ops@citruslabs.com",
      orderId: "ord_1",
      policy: "revoke",
      ip: "127.0.0.1",
      db: mockDb,
    });

    expect(emailSentCount).toBe(1);
    expect(orders.get("ord_1").status).toBe(OrderStatus.REFUNDED);
    expect(auditLogs.map((a) => a.action)).toEqual([
      "entitlement.manual_grant",
      "entitlement.manual_revoke",
      "order.resend_email",
      "order.mark_refunded",
    ]);
  });
});
