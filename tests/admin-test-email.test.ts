import { AdminRole, MembershipTier } from "@prisma/client";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DELETE as clearTestEmailLogs,
  POST as testEmailPost,
} from "@/app/api/admin/health/test-email/route";
import { prisma } from "@/lib/db";
import * as emailModule from "@/lib/email";
import {
  buildOrderConfirmationEmail,
  buildPaymentFailedEmail,
} from "@/lib/email/templates";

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

function mockVerifiedAdmin() {
  return vi.spyOn(prisma.adminSession, "findUnique").mockResolvedValue({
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
}

describe("Admin transactional email tester", () => {
  it("renders confirmation and payment-failed transactional templates cleanly", () => {
    const okMail = buildOrderConfirmationEmail({
      orderId: "ord_123",
      tier: MembershipTier.PRO,
      amount: 2400,
      currency: "USD",
      provider: "dodo",
      appUrl: "https://citruslabs.co",
    });
    expect(okMail.subject).toContain("Pro Vault membership is confirmed");
    expect(okMail.html).toContain("$24 USD");

    const failMail = buildPaymentFailedEmail({
      orderId: "ord_456",
      tier: MembershipTier.STARTER,
      amount: 49900,
      currency: "INR",
      provider: "razorpay",
      reason: "UPI collect expired",
      appUrl: "https://citruslabs.co",
    });
    expect(failMail.subject).toContain("Payment failed");
    expect(failMail.html).toContain("₹499 INR");
    expect(failMail.html).toContain("UPI collect expired");
    expect(failMail.html).toContain("Retry Checkout");
    expect(failMail.text).toContain("retry checkout");
  });

  it("blocks non-admin callers and executes success, payment-failed, simulated-failure, and cleanup actions", async () => {
    process.env.ADMIN_HOST = "admin.citruslabs.com";

    const publicReq = new NextRequest(
      "https://citruslabs.com/api/admin/health/test-email",
      {
        method: "POST",
        headers: {
          host: "citruslabs.com",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          toEmail: "ops@citruslabs.co",
          scenario: "order_success",
        }),
      }
    );
    expect((await testEmailPost(publicReq)).status).toBe(404);

    mockVerifiedAdmin();
    vi.spyOn(prisma.adminAuditLog, "create").mockResolvedValue({} as never);
    const sendSpy = vi
      .spyOn(emailModule, "sendEmail")
      .mockResolvedValue({ sent: true, provider: "resend", messageId: "re_msg_1" });

    const successRes = await testEmailPost(
      new NextRequest("https://admin.citruslabs.com/api/admin/health/test-email", {
        method: "POST",
        headers: {
          host: "admin.citruslabs.com",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          toEmail: "delivered@resend.dev",
          scenario: "order_success",
          tier: "PRO",
          currency: "USD",
        }),
      })
    );
    expect(successRes.status).toBe(200);
    expect(await successRes.json()).toMatchObject({
      ok: true,
      scenario: "order_success",
      provider: "resend",
      messageId: "re_msg_1",
      status: "sent",
    });
    expect(sendSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "delivered@resend.dev",
        subject: expect.stringMatching(/^\[TEST\]/),
      })
    );

    const failNoticeRes = await testEmailPost(
      new NextRequest("https://admin.citruslabs.com/api/admin/health/test-email", {
        method: "POST",
        headers: {
          host: "admin.citruslabs.com",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          toEmail: "ops@citruslabs.co",
          scenario: "payment_failed",
          tier: "STARTER",
          currency: "INR",
        }),
      })
    );
    expect(failNoticeRes.status).toBe(200);
    expect(sendSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        to: "ops@citruslabs.co",
        subject: "[TEST] Payment failed for your CitrusLabs Starter order",
      })
    );

    const logCreateSpy = vi
      .spyOn(prisma.emailLog, "create")
      .mockResolvedValue({ id: "log_fail" } as never);
    const simRes = await testEmailPost(
      new NextRequest("https://admin.citruslabs.com/api/admin/health/test-email", {
        method: "POST",
        headers: {
          host: "admin.citruslabs.com",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          toEmail: "bounced@resend.dev",
          scenario: "simulate_delivery_failure",
        }),
      })
    );
    expect(simRes.status).toBe(200);
    expect(logCreateSpy).toHaveBeenCalledWith({
      data: expect.objectContaining({
        toEmail: "bounced@resend.dev",
        status: "failed",
      }),
    });

    const delSpy = vi
      .spyOn(prisma.emailLog, "deleteMany")
      .mockResolvedValue({ count: 2 } as never);
    const clearRes = await clearTestEmailLogs(
      new NextRequest("https://admin.citruslabs.com/api/admin/health/test-email", {
        method: "DELETE",
        headers: { host: "admin.citruslabs.com" },
      })
    );
    expect(clearRes.status).toBe(200);
    expect(delSpy).toHaveBeenCalledWith({
      where: { subject: { startsWith: "[TEST]" } },
    });
  });
});
