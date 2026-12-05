import crypto from "crypto";
import {
  MembershipTier,
  OrderStatus,
  PaymentProvider as PrismaPaymentProvider,
  WebhookEventStatus,
} from "@prisma/client";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as razorpayVerifyPost } from "@/app/api/payments/razorpay/verify/route";
import { POST as razorpayWebhookPost } from "@/app/api/webhooks/razorpay/route";
import { prisma } from "@/lib/db";
import {
  ProviderDisabledError,
  RazorpayProvider,
  replayFailedWebhookEvent,
  resetPaymentProviderRegistry,
  verifyRazorpayCheckoutSignature,
  WebhookSignatureError,
} from "@/lib/payments";
import { vi } from "vitest";

describe("Razorpay disabled stub and 404 route gating", () => {
  it("returns 404 from /api/webhooks/razorpay when PAYMENT_RAZORPAY_ENABLED is not true", async () => {
    delete process.env.PAYMENT_RAZORPAY_ENABLED;
    const req = new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
      method: "POST",
      body: JSON.stringify({ event: "payment.captured" }),
    });
    const res = await razorpayWebhookPost(req);
    expect(res.status).toBe(404);
  });

  it("verifies Razorpay HMAC signature and normalizes events when explicitly enabled", async () => {
    const secret = "rzp_webhook_secret_123456";
    const razorpay = new RazorpayProvider({
      enabled: true,
      keyId: "rzp_test_123",
      keySecret: "rzp_secret",
      webhookSecret: secret,
    });

    const rawBody = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_rzp_99",
            order_id: "order_rzp_1",
            amount: 149900,
            currency: "INR",
            email: "user@example.com",
            notes: { order_id: "ord_internal_1" },
          },
        },
      },
    });

    const sig = crypto
      .createHmac("sha256", secret)
      .update(rawBody, "utf8")
      .digest("hex");

    const event = await razorpay.handleWebhook(rawBody, {
      "x-razorpay-signature": sig,
      "x-razorpay-event-id": "evt_rzp_1",
    });

    expect(event).toMatchObject({
      type: "paid",
      provider: "razorpay",
      providerOrderId: "order_rzp_1",
      providerPaymentId: "pay_rzp_99",
      internalOrderId: "ord_internal_1",
      amount: 149900,
      currency: "INR",
    });

    await expect(
      razorpay.handleWebhook(rawBody, {
        "x-razorpay-signature": "0".repeat(64),
      })
    ).rejects.toThrow(WebhookSignatureError);

    const disabled = new RazorpayProvider({ enabled: false });
    await expect(
      disabled.createCheckout({
        orderId: "o1",
        tier: MembershipTier.STARTER,
        currency: "INR",
        amount: 49900,
        customerEmail: "a@b.com",
        successUrl: "http://localhost/s",
        cancelUrl: "http://localhost/c",
      })
    ).rejects.toThrow(ProviderDisabledError);
  });

  it("verifies Razorpay Standard Checkout HMAC-SHA256 signature and rejects tampered signatures", async () => {
    const keySecret = "test_secret_abc123";
    const orderId = "order_rzp_123";
    const paymentId = "pay_rzp_456";
    const validSig = crypto
      .createHmac("sha256", keySecret)
      .update(`${orderId}|${paymentId}`, "utf8")
      .digest("hex");

    expect(() =>
      verifyRazorpayCheckoutSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: validSig,
        keySecret,
      })
    ).not.toThrow();

    expect(() =>
      verifyRazorpayCheckoutSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: "f".repeat(64),
        keySecret,
      })
    ).toThrow(WebhookSignatureError);

    const enabled = new RazorpayProvider({
      enabled: true,
      keyId: "rzp_test_123",
      keySecret,
    });
    await expect(
      enabled.createCheckout({
        orderId: "o_small",
        tier: MembershipTier.STARTER,
        currency: "INR",
        amount: 50,
        customerEmail: "a@b.com",
        successUrl: "http://localhost/s",
        cancelUrl: "http://localhost/c",
      })
    ).rejects.toThrow(/100 paise/);

    process.env.PAYMENT_RAZORPAY_ENABLED = "true";
    process.env.RAZORPAY_KEY_ID = "rzp_test_123";
    process.env.RAZORPAY_KEY_SECRET = keySecret;
    resetPaymentProviderRegistry();

    const findOrderSpy = vi.spyOn(prisma.order, "findUnique").mockResolvedValue({
      id: "ord_rzp_db",
      provider: PrismaPaymentProvider.RAZORPAY,
      providerOrderId: orderId,
      amount: 49900,
      currency: "INR",
      customerEmail: "buyer@example.com",
    } as never);
    const siteSettingsSpy = vi
      .spyOn(prisma.siteSettings, "findUnique")
      .mockResolvedValue({ maintenanceMode: false } as never);

    try {
      const badReq = new NextRequest(
        "http://localhost:3000/api/payments/razorpay/verify",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            orderId: "ord_rzp_db",
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            razorpay_signature: "0".repeat(64),
          }),
        }
      );
      const badRes = await razorpayVerifyPost(badReq);
      expect(badRes.status).toBe(400);
    } finally {
      findOrderSpy.mockRestore();
      siteSettingsSpy.mockRestore();
      delete process.env.PAYMENT_RAZORPAY_ENABLED;
      delete process.env.RAZORPAY_KEY_ID;
      delete process.env.RAZORPAY_KEY_SECRET;
      resetPaymentProviderRegistry();
    }
  });
});

describe("Failed webhook replay", () => {
  it("re-processes a failed webhook event and grants entitlement once fixed", async () => {
    const orders = new Map<string, any>([
      [
        "ord_retry",
        {
          id: "ord_retry",
          userId: "usr_retry",
          customerEmail: "retry@example.com",
          provider: PrismaPaymentProvider.DODO,
          providerOrderId: "cks_retry",
          providerPaymentId: null,
          tier: MembershipTier.PRO,
          amount: 2400,
          currency: "USD",
          status: OrderStatus.PENDING,
          paidAt: null,
          confirmationEmailSentAt: null,
        },
      ],
    ]);
    const entitlements = new Map<string, any>();
    const webhookEvents = new Map<string, any>([
      [
        "whe_failed_1",
        {
          id: "whe_failed_1",
          provider: PrismaPaymentProvider.DODO,
          eventId: "msg_retry_1",
          eventType: "payment.succeeded",
          status: WebhookEventStatus.FAILED,
          error: "Temporary DB timeout",
          payload: {
            type: "payment.succeeded",
            data: {
              payment_id: "pay_retry_1",
              checkout_session_id: "cks_retry",
              total_amount: 2400,
              currency: "USD",
              metadata: { order_id: "ord_retry" },
            },
          },
        },
      ],
    ]);

    const mockDb: any = {
      $transaction: async (fn: any) => fn(mockDb),
      webhookEvent: {
        findUnique: async ({ where }: any) => {
          if (where.id) return webhookEvents.get(where.id) ?? null;
          if (where.provider_eventId) {
            for (const row of webhookEvents.values()) {
              if (
                row.provider === where.provider_eventId.provider &&
                row.eventId === where.provider_eventId.eventId
              ) {
                return row;
              }
            }
          }
          return null;
        },
        update: async ({ where, data }: any) => {
          const row = webhookEvents.get(where.id);
          const updated = { ...row, ...data };
          webhookEvents.set(where.id, updated);
          return updated;
        },
      },
      order: {
        findUnique: async ({ where }: any) => orders.get(where.id) ?? null,
        update: async ({ where, data }: any) => {
          const updated = { ...orders.get(where.id), ...data };
          orders.set(where.id, updated);
          return updated;
        },
        updateMany: async ({ where, data }: any) => {
          const row = orders.get(where.id);
          if (row.confirmationEmailSentAt !== null && where.confirmationEmailSentAt === null) {
            return { count: 0 };
          }
          orders.set(where.id, { ...row, ...data });
          return { count: 1 };
        },
      },
      entitlement: {
        findUnique: async ({ where }: any) =>
          entitlements.get(`${where.userId_tier.userId}:${where.userId_tier.tier}`) ?? null,
        create: async ({ data }: any) => {
          const row = { id: "ent_retry", revokedAt: null, flaggedForReview: false, ...data };
          entitlements.set(`${data.userId}:${data.tier}`, row);
          return row;
        },
      },
    };

    const result = await replayFailedWebhookEvent({
      webhookEventId: "whe_failed_1",
      db: mockDb,
    });

    expect(result).toMatchObject({
      duplicate: false,
      status: "processed",
      orderId: "ord_retry",
    });
    expect(orders.get("ord_retry").status).toBe(OrderStatus.PAID);
    expect(webhookEvents.get("whe_failed_1").status).toBe(
      WebhookEventStatus.PROCESSED
    );
    expect(entitlements.size).toBe(1);
  });
});
