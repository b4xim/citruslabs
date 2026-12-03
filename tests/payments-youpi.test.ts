import crypto from "crypto";
import { MembershipTier } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  verifyYoupiWebhookSignature,
  WebhookSignatureError,
  YoupiProvider,
} from "@/lib/payments";

const TEST_SECRET = "youpi-test-webhook-secret-32-chars-minimum";

function signYoupiRaw(rawBody: string, secret = TEST_SECRET): string {
  const hex = crypto
    .createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex");
  return `sha256=${hex}`;
}

function signYoupiTimestamped(
  timestampMs: number,
  rawBody: string,
  secret = TEST_SECRET
): string {
  const hex = crypto
    .createHmac("sha256", secret)
    .update(`${timestampMs}.${rawBody}`, "utf8")
    .digest("hex");
  return `sha256=${hex}`;
}

describe("YoupiProvider checkout creation", () => {
  it("posts rupees string amount and merchant headers to /api/v1/payments", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    const mockFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedInit = init;
      return new Response(
        JSON.stringify({
          paymentId: "pay_youpi_123",
          orderId: "ord_in_1",
          amount: "1499.00",
          amountPaise: "149900",
          currency: "INR",
          status: "ACTIVE",
          checkoutUrl: "https://pay.citruslabs.in/checkout/pay_youpi_123",
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      );
    };

    const youpi = new YoupiProvider({
      apiUrl: "https://pay.citruslabs.in/",
      merchantId: "mrc_001",
      apiKey: "key_001",
      webhookSecret: TEST_SECRET,
      allowObservedSuccess: false,
      fetchImpl: mockFetch,
    });

    const result = await youpi.createCheckout({
      orderId: "ord_in_1",
      tier: MembershipTier.PRO,
      currency: "INR",
      amount: 149900,
      customerEmail: "india@example.com",
      successUrl: "https://citruslabs.in/checkout/success?orderId=ord_in_1",
      cancelUrl: "https://citruslabs.in/#pricing",
    });

    expect(capturedUrl).toBe("https://pay.citruslabs.in/api/v1/payments");
    const headers = capturedInit?.headers as Record<string, string>;
    expect(headers["X-Merchant-Id"]).toBe("mrc_001");
    expect(headers["X-Merchant-Key"]).toBe("key_001");
    expect(headers["Idempotency-Key"]).toBe("ord_in_1");

    const body = JSON.parse(String(capturedInit?.body));
    expect(body.amount).toBe("1499.00");
    expect(body.currency).toBe("INR");
    expect(result).toMatchObject({
      provider: "youpi",
      providerOrderId: "pay_youpi_123",
      redirectUrl: "https://pay.citruslabs.in/checkout/pay_youpi_123",
    });
  });
});

describe("YoupiProvider settlement safety and webhook verification", () => {
  const nowMs = 1_700_000_000_000;

  it("ignores OBSERVED_SUCCESS by default and only marks paid on RECONCILED", async () => {
    const strictYoupi = new YoupiProvider({
      apiUrl: "https://pay.citruslabs.in",
      merchantId: "mrc_001",
      apiKey: "key_001",
      webhookSecret: TEST_SECRET,
      allowObservedSuccess: false,
      nowMs: () => nowMs,
    });

    const observedPayload = JSON.stringify({
      event: "OBSERVED_SUCCESS",
      settlementState: "NOT_RECONCILED",
      paymentId: "pay_youpi_123",
      orderId: "ord_in_1",
      amountPaise: 149900,
      currency: "INR",
      timestamp: nowMs - 5000,
    });

    const observedEvent = await strictYoupi.handleWebhook(observedPayload, {
      "x-gateway-signature": signYoupiRaw(observedPayload),
      "x-gateway-delivery-id": "del_1",
      "x-gateway-event": "OBSERVED_SUCCESS",
    });
    expect(observedEvent.type).toBe("ignored");

    const reconciledPayload = JSON.stringify({
      event: "RECONCILED",
      settlementState: "RECONCILED",
      paymentId: "pay_youpi_123",
      orderId: "ord_in_1",
      amountPaise: 149900,
      currency: "INR",
      timestamp: nowMs - 1000,
    });

    const reconciledEvent = await strictYoupi.handleWebhook(reconciledPayload, {
      "x-gateway-signature": signYoupiRaw(reconciledPayload),
      "x-gateway-delivery-id": "del_2",
      "x-gateway-event": "RECONCILED",
    });
    expect(reconciledEvent).toMatchObject({
      type: "paid",
      eventId: "del_2",
      provider: "youpi",
      providerPaymentId: "pay_youpi_123",
      internalOrderId: "ord_in_1",
      amount: 149900,
      currency: "INR",
    });
  });

  it("allows OBSERVED_SUCCESS only when allowObservedSuccess is explicitly enabled", async () => {
    const testModeYoupi = new YoupiProvider({
      apiUrl: "https://pay.citruslabs.in",
      merchantId: "mrc_001",
      apiKey: "key_001",
      webhookSecret: TEST_SECRET,
      allowObservedSuccess: true,
      nowMs: () => nowMs,
    });

    const payload = JSON.stringify({
      event: "OBSERVED_SUCCESS",
      settlementState: "NOT_RECONCILED",
      paymentId: "pay_youpi_test",
      orderId: "ord_in_2",
      amountPaise: 49900,
      currency: "INR",
      timestamp: nowMs,
    });

    const event = await testModeYoupi.handleWebhook(payload, {
      "x-gateway-signature": signYoupiTimestamped(nowMs, payload),
      "x-gateway-timestamp": String(nowMs),
      "x-gateway-delivery-id": "del_3",
    });
    expect(event.type).toBe("paid");
  });

  it("maps MANUAL_REVIEW and COD SUCCESS to ignored, and FAILED/EXPIRED/CANCELLED to failed", async () => {
    const youpi = new YoupiProvider({
      apiUrl: "https://pay.citruslabs.in",
      merchantId: "mrc_001",
      apiKey: "key_001",
      webhookSecret: TEST_SECRET,
      allowObservedSuccess: false,
      nowMs: () => nowMs,
    });

    for (const [ev, expected] of [
      ["MANUAL_REVIEW", "ignored"],
      ["SUCCESS", "ignored"],
      ["FAILED", "failed"],
      ["EXPIRED", "failed"],
      ["CANCELLED", "failed"],
    ] as const) {
      const payload = JSON.stringify({
        event: ev,
        paymentId: "pay_x",
        orderId: "ord_x",
        timestamp: nowMs,
      });
      const res = await youpi.handleWebhook(payload, {
        "x-gateway-signature": signYoupiRaw(payload),
        "x-gateway-delivery-id": `del_${ev}`,
      });
      expect(res.type).toBe(expected);
    }
  });

  it("rejects invalid signatures, missing sha256 prefix, and expired timestamps", () => {
    const payload = JSON.stringify({ event: "RECONCILED", timestamp: nowMs });

    expect(() =>
      verifyYoupiWebhookSignature({
        rawBody: payload,
        headers: { "x-gateway-signature": "deadbeef" },
        secret: TEST_SECRET,
        nowMs,
      })
    ).toThrow(WebhookSignatureError);

    expect(() =>
      verifyYoupiWebhookSignature({
        rawBody: payload + " ",
        headers: { "x-gateway-signature": signYoupiRaw(payload) },
        secret: TEST_SECRET,
        nowMs,
      })
    ).toThrow(WebhookSignatureError);

    const oldTs = nowMs - 3 * 60 * 60 * 1000;
    expect(() =>
      verifyYoupiWebhookSignature({
        rawBody: payload,
        headers: {
          "x-gateway-signature": signYoupiTimestamped(oldTs, payload),
          "x-gateway-timestamp": String(oldTs),
        },
        secret: TEST_SECRET,
        nowMs,
      })
    ).toThrow(WebhookSignatureError);
  });
});
