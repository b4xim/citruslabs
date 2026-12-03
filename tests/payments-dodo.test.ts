import crypto from "crypto";
import { MembershipTier } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  DodoProvider,
  verifyDodoWebhookSignature,
  WebhookSignatureError,
} from "@/lib/payments";

const RAW_KEY = Buffer.from("dodo-test-signing-key-32-bytes!!", "utf8");
const WHSEC = `whsec_${RAW_KEY.toString("base64")}`;

function signStandardWebhook(
  webhookId: string,
  timestampSec: number,
  rawBody: string
): string {
  const sig = crypto
    .createHmac("sha256", RAW_KEY)
    .update(`${webhookId}.${timestampSec}.${rawBody}`, "utf8")
    .digest("base64");
  return `v1,${sig}`;
}

describe("DodoProvider checkout creation", () => {
  it("posts to test.dodopayments.com/checkouts and returns session_id + checkout_url", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    const mockFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedInit = init;
      return new Response(
        JSON.stringify({
          session_id: "cks_test_001",
          checkout_url: "https://test.checkout.dodopayments.com/session/cks_test_001",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const dodo = new DodoProvider({
      apiKey: "dodo_test_key",
      webhookSecret: WHSEC,
      mode: "test",
      productIds: {
        STARTER: "pdt_starter_1",
        PRO: "pdt_pro_1",
      },
      fetchImpl: mockFetch,
    });

    const result = await dodo.createCheckout({
      orderId: "ord_abc",
      tier: MembershipTier.PRO,
      currency: "USD",
      amount: 2400,
      customerEmail: "buyer@example.com",
      successUrl: "https://citruslabs.example/checkout/success?orderId=ord_abc",
      cancelUrl: "https://citruslabs.example/#pricing",
    });

    expect(capturedUrl).toBe("https://test.dodopayments.com/checkouts");
    expect(capturedInit?.method).toBe("POST");
    const sentBody = JSON.parse(String(capturedInit?.body));
    expect(sentBody).toMatchObject({
      product_cart: [{ product_id: "pdt_pro_1", quantity: 1 }],
      customer: { email: "buyer@example.com" },
      metadata: { order_id: "ord_abc", tier: "PRO", currency: "USD" },
    });
    expect(result).toMatchObject({
      provider: "dodo",
      providerOrderId: "cks_test_001",
      redirectUrl: "https://test.checkout.dodopayments.com/session/cks_test_001",
    });
  });
});

describe("DodoProvider Standard Webhooks verification and event normalization", () => {
  const nowSec = 1_700_000_000;
  const dodo = new DodoProvider({
    apiKey: "dodo_test_key",
    webhookSecret: WHSEC,
    mode: "test",
    productIds: { STARTER: "pdt_s", PRO: "pdt_p" },
    nowMs: () => nowSec * 1000,
  });

  it("verifies valid Standard Webhooks signatures and normalizes payment.succeeded", async () => {
    const payload = JSON.stringify({
      business_id: "bus_123",
      type: "payment.succeeded",
      timestamp: "2026-12-03T12:00:00Z",
      data: {
        payload_type: "Payment",
        payment_id: "pay_999",
        checkout_session_id: "cks_test_001",
        total_amount: 2400,
        currency: "USD",
        customer: { email: "Buyer@Example.com" },
        metadata: { order_id: "ord_abc" },
      },
    });

    const sig = signStandardWebhook("msg_1", nowSec - 10, payload);
    const event = await dodo.handleWebhook(payload, {
      "webhook-id": "msg_1",
      "webhook-timestamp": String(nowSec - 10),
      "webhook-signature": sig,
    });

    expect(event).toMatchObject({
      type: "paid",
      eventId: "msg_1",
      eventType: "payment.succeeded",
      provider: "dodo",
      providerOrderId: "cks_test_001",
      providerPaymentId: "pay_999",
      internalOrderId: "ord_abc",
      amount: 2400,
      currency: "USD",
      email: "buyer@example.com",
    });
  });

  it("normalizes refund.succeeded, dispute.opened, and payment.failed", async () => {
    for (const [dodoType, expected] of [
      ["refund.succeeded", "refunded"],
      ["dispute.opened", "disputed"],
      ["payment.failed", "failed"],
      ["payout.created", "ignored"],
    ] as const) {
      const payload = JSON.stringify({
        type: dodoType,
        data: { payment_id: "pay_999", metadata: { order_id: "ord_abc" } },
      });
      const sig = signStandardWebhook(`msg_${dodoType}`, nowSec, payload);
      const event = await dodo.handleWebhook(payload, {
        "webhook-id": `msg_${dodoType}`,
        "webhook-timestamp": String(nowSec),
        "webhook-signature": sig,
      });
      expect(event.type).toBe(expected);
    }
  });

  it("rejects tampered payloads, invalid signatures, and stale timestamps", () => {
    const payload = JSON.stringify({ type: "payment.succeeded", data: {} });
    const sig = signStandardWebhook("msg_bad", nowSec, payload);

    expect(() =>
      verifyDodoWebhookSignature({
        rawBody: payload + " ",
        headers: {
          "webhook-id": "msg_bad",
          "webhook-timestamp": String(nowSec),
          "webhook-signature": sig,
        },
        secret: WHSEC,
        nowMs: nowSec * 1000,
      })
    ).toThrow(WebhookSignatureError);

    expect(() =>
      verifyDodoWebhookSignature({
        rawBody: payload,
        headers: {
          "webhook-id": "msg_bad",
          "webhook-timestamp": String(nowSec - 600),
          "webhook-signature": signStandardWebhook("msg_bad", nowSec - 600, payload),
        },
        secret: WHSEC,
        nowMs: nowSec * 1000,
      })
    ).toThrow(WebhookSignatureError);
  });
});
