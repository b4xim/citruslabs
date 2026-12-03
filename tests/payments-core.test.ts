import {
  MembershipTier,
  OrderStatus,
  PaymentProvider as PrismaPaymentProvider,
  PrismaClient,
  WebhookEventStatus,
} from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  getPaymentProvider,
  getServerTierPrice,
  grantEntitlement,
  handleOrderReversal,
  processVerifiedWebhookEvent,
  ProviderDisabledError,
  receiveAndProcessWebhook,
  TierPriceNotFoundError,
  WebhookSignatureError,
} from "@/lib/payments";
import type { PaymentProvider } from "@/lib/payments/types";

function createInMemoryPaymentDb() {
  const orders = new Map<string, any>();
  const entitlements = new Map<string, any>();
  const webhookEvents = new Map<string, any>();
  const tierPrices = new Map<string, any>();

  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const db: any = {
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(db),
    tierPrice: {
      findUnique: async ({ where }: any) => {
        const key = `${where.tier_currency.tier}:${where.tier_currency.currency}`;
        return tierPrices.get(key) ?? null;
      },
    },
    order: {
      findUnique: async ({ where }: any) => {
        if (where.id) return orders.get(where.id) ?? null;
        if (where.provider_providerPaymentId) {
          const { provider, providerPaymentId } = where.provider_providerPaymentId;
          for (const o of orders.values()) {
            if (o.provider === provider && o.providerPaymentId === providerPaymentId) {
              return o;
            }
          }
        }
        if (where.provider_providerOrderId) {
          const { provider, providerOrderId } = where.provider_providerOrderId;
          for (const o of orders.values()) {
            if (o.provider === provider && o.providerOrderId === providerOrderId) {
              return o;
            }
          }
        }
        return null;
      },
      update: async ({ where, data }: any) => {
        const existing = orders.get(where.id);
        if (!existing) throw new Error("Order not found");
        const updated = { ...existing, ...data };
        orders.set(where.id, updated);
        return updated;
      },
      updateMany: async ({ where, data }: any) => {
        const existing = orders.get(where.id);
        if (!existing) return { count: 0 };
        if (
          "confirmationEmailSentAt" in where &&
          where.confirmationEmailSentAt === null &&
          existing.confirmationEmailSentAt !== null
        ) {
          return { count: 0 };
        }
        orders.set(where.id, { ...existing, ...data });
        return { count: 1 };
      },
    },
    entitlement: {
      findUnique: async ({ where }: any) => {
        const key = `${where.userId_tier.userId}:${where.userId_tier.tier}`;
        return entitlements.get(key) ?? null;
      },
      create: async ({ data }: any) => {
        const row = {
          id: nextId("ent"),
          revokedAt: null,
          flaggedForReview: false,
          flagReason: null,
          ...data,
        };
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
    webhookEvent: {
      findUnique: async ({ where }: any) => {
        const key = `${where.provider_eventId.provider}:${where.provider_eventId.eventId}`;
        return webhookEvents.get(key) ?? null;
      },
      create: async ({ data }: any) => {
        const key = `${data.provider}:${data.eventId}`;
        if (webhookEvents.has(key)) {
          const err: any = new Error("Unique constraint");
          err.code = "P2002";
          throw err;
        }
        const row = { id: nextId("whe"), receivedAt: new Date(), ...data };
        webhookEvents.set(key, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        for (const [k, v] of webhookEvents.entries()) {
          if (v.id === where.id) {
            const updated = { ...v, ...data };
            webhookEvents.set(k, updated);
            return updated;
          }
        }
        throw new Error("WebhookEvent not found");
      },
    },
  };

  return { db: db as PrismaClient, orders, entitlements, webhookEvents, tierPrices };
}

describe("Shared grantEntitlement idempotency", () => {
  it("grants entitlement once and prevents duplicate emails or entitlements on repeated runs", async () => {
    const { db, orders, entitlements } = createInMemoryPaymentDb();
    orders.set("ord_1", {
      id: "ord_1",
      userId: "usr_1",
      customerEmail: "buyer@example.com",
      provider: PrismaPaymentProvider.DODO,
      providerOrderId: "cks_123",
      providerPaymentId: "pay_123",
      tier: MembershipTier.PRO,
      amount: 2400,
      currency: "USD",
      status: OrderStatus.PENDING,
      paidAt: null,
      confirmationEmailSentAt: null,
    });

    const first = await grantEntitlement("ord_1", db);
    expect(first).toMatchObject({
      granted: true,
      alreadyPaid: false,
      shouldSendConfirmationEmail: true,
      orderId: "ord_1",
      userId: "usr_1",
      tier: MembershipTier.PRO,
    });
    expect(orders.get("ord_1").status).toBe(OrderStatus.PAID);
    expect(entitlements.size).toBe(1);

    // Second invocation for the same order
    const second = await grantEntitlement("ord_1", db);
    expect(second).toMatchObject({
      granted: true,
      alreadyPaid: true,
      shouldSendConfirmationEmail: false,
    });
    expect(entitlements.size).toBe(1);
  });

  it("refuses to grant entitlement if order is refunded or disputed", async () => {
    const { db, orders, entitlements } = createInMemoryPaymentDb();
    orders.set("ord_ref", {
      id: "ord_ref",
      userId: "usr_2",
      customerEmail: "buyer@example.com",
      provider: PrismaPaymentProvider.DODO,
      tier: MembershipTier.STARTER,
      amount: 900,
      currency: "USD",
      status: OrderStatus.REFUNDED,
      paidAt: null,
      confirmationEmailSentAt: null,
    });

    const result = await grantEntitlement("ord_ref", db);
    expect(result.granted).toBe(false);
    expect(result.shouldSendConfirmationEmail).toBe(false);
    expect(entitlements.size).toBe(0);
  });
});

describe("Webhook deduplication, signature rejection, and refund policies", () => {
  it("ignores duplicate webhook replays with the same (provider, eventId)", async () => {
    const { db, orders, webhookEvents } = createInMemoryPaymentDb();
    orders.set("ord_dodo", {
      id: "ord_dodo",
      userId: "usr_10",
      customerEmail: "intl@example.com",
      provider: PrismaPaymentProvider.DODO,
      providerOrderId: "cks_abc",
      providerPaymentId: null,
      tier: MembershipTier.PRO,
      amount: 2400,
      currency: "USD",
      status: OrderStatus.PENDING,
      paidAt: null,
      confirmationEmailSentAt: null,
    });

    const event = {
      type: "paid" as const,
      eventId: "msg_evt_001",
      eventType: "payment.succeeded",
      provider: "dodo" as const,
      providerOrderId: "cks_abc",
      providerPaymentId: "pay_dodo_999",
      internalOrderId: "ord_dodo",
      amount: 2400,
      currency: "USD",
      email: "intl@example.com",
      raw: { id: "msg_evt_001" },
    };

    const first = await processVerifiedWebhookEvent({ event, db });
    expect(first).toMatchObject({
      duplicate: false,
      status: "processed",
      orderId: "ord_dodo",
      shouldSendConfirmationEmail: true,
    });
    expect(orders.get("ord_dodo").providerPaymentId).toBe("pay_dodo_999");

    const replay = await processVerifiedWebhookEvent({ event, db });
    expect(replay).toMatchObject({
      duplicate: true,
      status: "ignored",
    });
    expect(webhookEvents.size).toBe(1);
    expect(
      webhookEvents.get(`${PrismaPaymentProvider.DODO}:msg_evt_001`).status
    ).toBe(WebhookEventStatus.PROCESSED);
  });

  it("rejects invalid webhook signatures before touching database", async () => {
    const { db, webhookEvents } = createInMemoryPaymentDb();
    const fakeProvider: PaymentProvider = {
      name: "dodo",
      supportedCurrencies: ["USD"],
      isEnabled: () => true,
      createCheckout: async () => ({ provider: "dodo", providerOrderId: "x" }),
      handleWebhook: async () => {
        throw new WebhookSignatureError("Invalid signature header");
      },
    };

    await expect(
      receiveAndProcessWebhook({
        providerName: "dodo",
        rawBody: "{}",
        headers: {},
        provider: fakeProvider,
        db,
      })
    ).rejects.toThrow(WebhookSignatureError);

    expect(webhookEvents.size).toBe(0);
  });

  it("applies REFUND_POLICY=revoke vs flag cleanly", async () => {
    const { db, orders, entitlements } = createInMemoryPaymentDb();
    orders.set("ord_r", {
      id: "ord_r",
      userId: "usr_r",
      customerEmail: "r@example.com",
      provider: PrismaPaymentProvider.DODO,
      tier: MembershipTier.PRO,
      amount: 2400,
      currency: "USD",
      status: OrderStatus.PENDING,
      paidAt: null,
      confirmationEmailSentAt: null,
    });

    await grantEntitlement("ord_r", db);

    const flagged = await handleOrderReversal("ord_r", "disputed", {
      policy: "flag",
      db,
    });
    expect(flagged.newStatus).toBe(OrderStatus.DISPUTED);
    expect(entitlements.get("usr_r:PRO").flaggedForReview).toBe(true);
    expect(entitlements.get("usr_r:PRO").revokedAt).toBeNull();

    const revoked = await handleOrderReversal("ord_r", "refunded", {
      policy: "revoke",
      db,
    });
    expect(revoked.newStatus).toBe(OrderStatus.REFUNDED);
    expect(entitlements.get("usr_r:PRO").revokedAt).toBeInstanceOf(Date);
  });
});

describe("Server-side tier price lookup and disabled Razorpay flag", () => {
  it("resolves active tier prices and rejects missing or inactive rows", async () => {
    const { db, tierPrices } = createInMemoryPaymentDb();
    tierPrices.set("PRO:USD", {
      id: "tp_1",
      tier: MembershipTier.PRO,
      currency: "USD",
      amount: 2400,
      active: true,
    });
    tierPrices.set("STARTER:INR", {
      id: "tp_2",
      tier: MembershipTier.STARTER,
      currency: "INR",
      amount: 49900,
      active: false,
    });

    const proUsd = await getServerTierPrice(MembershipTier.PRO, "USD", db);
    expect(proUsd).toEqual({
      tier: MembershipTier.PRO,
      currency: "USD",
      amount: 2400,
    });

    await expect(
      getServerTierPrice(MembershipTier.STARTER, "INR", db)
    ).rejects.toThrow(TierPriceNotFoundError);
  });

  it("keeps Razorpay disabled unless PAYMENT_RAZORPAY_ENABLED=true", async () => {
    delete process.env.PAYMENT_RAZORPAY_ENABLED;
    const razorpay = getPaymentProvider("razorpay");
    expect(razorpay.isEnabled()).toBe(false);
    await expect(
      razorpay.createCheckout({
        orderId: "ord_1",
        tier: MembershipTier.PRO,
        currency: "INR",
        amount: 149900,
        customerEmail: "a@b.com",
        successUrl: "http://localhost:3000/success",
        cancelUrl: "http://localhost:3000/cancel",
      })
    ).rejects.toThrow(ProviderDisabledError);
  });
});
