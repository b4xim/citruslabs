import crypto from "crypto";
import {
  CreateCheckoutInput,
  CreateCheckoutResult,
  getWebhookHeader,
  NormalizedWebhookEvent,
  NormalizedWebhookEventType,
  PaymentProvider,
  ProviderDisabledError,
  WebhookHeaders,
  WebhookSignatureError,
} from "./types";

export interface RazorpayProviderConfig {
  enabled: boolean;
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  fetchImpl?: typeof fetch;
}

export function verifyRazorpayWebhookSignature(params: {
  rawBody: string;
  headers: WebhookHeaders;
  secret: string;
}): void {
  if (!params.secret) {
    throw new WebhookSignatureError("RAZORPAY_WEBHOOK_SECRET is not configured.");
  }

  const providedHex = getWebhookHeader(params.headers, "x-razorpay-signature");
  if (!providedHex || !/^[a-f0-9]{64}$/i.test(providedHex.trim())) {
    throw new WebhookSignatureError(
      "Missing or invalid x-razorpay-signature header."
    );
  }

  const expectedHex = crypto
    .createHmac("sha256", params.secret)
    .update(params.rawBody, "utf8")
    .digest("hex");

  const providedBuf = Buffer.from(providedHex.trim().toLowerCase(), "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    throw new WebhookSignatureError("Razorpay webhook signature mismatch.");
  }
}

export function verifyRazorpayCheckoutSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  keySecret: string;
}): void {
  if (!params.keySecret) {
    throw new WebhookSignatureError("RAZORPAY_KEY_SECRET is not configured.");
  }

  const providedHex = params.razorpaySignature.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(providedHex)) {
    throw new WebhookSignatureError("Invalid Razorpay checkout signature format.");
  }

  const expectedHex = crypto
    .createHmac("sha256", params.keySecret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`, "utf8")
    .digest("hex");

  const providedBuf = Buffer.from(providedHex, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    throw new WebhookSignatureError("Razorpay payment signature mismatch.");
  }
}

function mapRazorpayEvent(eventName: string): NormalizedWebhookEventType {
  switch (eventName) {
    case "payment.captured":
    case "order.paid":
      return "paid";
    case "payment.failed":
      return "failed";
    case "refund.processed":
      return "refunded";
    case "payment.dispute.created":
    case "payment.dispute.lost":
      return "disputed";
    default:
      return "ignored";
  }
}

export function normalizeRazorpayWebhookPayload(params: {
  parsed: Record<string, any>;
  eventIdOverride?: string;
}): NormalizedWebhookEvent {
  const { parsed } = params;
  const eventType = String(parsed.event ?? "");
  const paymentEntity = parsed.payload?.payment?.entity ?? {};
  const orderEntity = parsed.payload?.order?.entity ?? {};
  const refundEntity = parsed.payload?.refund?.entity ?? {};
  const notes = paymentEntity.notes ?? orderEntity.notes ?? {};

  const providerPaymentId =
    typeof paymentEntity.id === "string"
      ? paymentEntity.id
      : typeof refundEntity.payment_id === "string"
      ? refundEntity.payment_id
      : undefined;

  const providerOrderId =
    typeof paymentEntity.order_id === "string"
      ? paymentEntity.order_id
      : typeof orderEntity.id === "string"
      ? orderEntity.id
      : undefined;

  const eventId =
    params.eventIdOverride ??
    `${eventType}:${providerPaymentId ?? providerOrderId ?? Date.now()}`;

  return {
    type: mapRazorpayEvent(eventType),
    eventId,
    eventType,
    provider: "razorpay",
    providerOrderId,
    providerPaymentId,
    internalOrderId:
      typeof notes.order_id === "string" ? notes.order_id : undefined,
    amount:
      typeof paymentEntity.amount === "number"
        ? paymentEntity.amount
        : typeof orderEntity.amount === "number"
        ? orderEntity.amount
        : undefined,
    currency:
      typeof paymentEntity.currency === "string"
        ? paymentEntity.currency.toUpperCase()
        : undefined,
    email:
      typeof paymentEntity.email === "string"
        ? paymentEntity.email.toLowerCase()
        : undefined,
    raw: parsed,
  };
}

export class RazorpayProvider implements PaymentProvider {
  public readonly name = "razorpay" as const;
  public readonly supportedCurrencies = ["INR"] as const;
  private readonly config: RazorpayProviderConfig;

  constructor(config?: Partial<RazorpayProviderConfig>) {
    this.config = {
      enabled:
        config?.enabled ?? process.env.PAYMENT_RAZORPAY_ENABLED === "true",
      keyId: config?.keyId ?? process.env.RAZORPAY_KEY_ID ?? "",
      keySecret: config?.keySecret ?? process.env.RAZORPAY_KEY_SECRET ?? "",
      webhookSecret:
        config?.webhookSecret ?? process.env.RAZORPAY_WEBHOOK_SECRET ?? "",
      fetchImpl: config?.fetchImpl ?? fetch,
    };
  }

  isEnabled(): boolean {
    return (
      this.config.enabled &&
      Boolean(this.config.keyId && this.config.keySecret)
    );
  }

  async createCheckout(input: CreateCheckoutInput): Promise<CreateCheckoutResult> {
    if (!this.isEnabled()) {
      throw new ProviderDisabledError("razorpay");
    }
    if (!this.config.keyId || !this.config.keySecret) {
      throw new Error("Razorpay credentials are not configured.");
    }
    if (!Number.isInteger(input.amount) || input.amount < 100) {
      throw new Error("Razorpay minimum order amount is 100 paise.");
    }

    const auth = Buffer.from(
      `${this.config.keyId}:${this.config.keySecret}`
    ).toString("base64");

    const res = await (this.config.fetchImpl ?? fetch)(
      "https://api.razorpay.com/v1/orders",
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: input.amount,
          currency: input.currency,
          receipt: input.orderId,
          notes: {
            order_id: input.orderId,
            tier: input.tier,
            customer_email: input.customerEmail,
          },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(
        `Razorpay order creation failed [HTTP ${res.status}]: ${errText}`
      );
    }

    const json = (await res.json()) as {
      id: string;
      amount: number;
      currency: string;
    };

    return {
      provider: "razorpay",
      providerOrderId: json.id,
      checkoutPayload: {
        keyId: this.config.keyId,
        razorpayOrderId: json.id,
        amount: json.amount,
        currency: json.currency,
        prefillEmail: input.customerEmail,
      },
    };
  }

  async handleWebhook(
    rawBody: string,
    headers: WebhookHeaders
  ): Promise<NormalizedWebhookEvent> {
    if (!this.isEnabled()) {
      throw new ProviderDisabledError("razorpay");
    }

    verifyRazorpayWebhookSignature({
      rawBody,
      headers,
      secret: this.config.webhookSecret,
    });

    let parsed: Record<string, any>;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      throw new WebhookSignatureError("Invalid JSON payload in Razorpay webhook.");
    }

    const eventHeaderId = getWebhookHeader(headers, "x-razorpay-event-id");
    return normalizeRazorpayWebhookPayload({
      parsed,
      eventIdOverride: eventHeaderId,
    });
  }
}
