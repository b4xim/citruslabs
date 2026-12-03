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

export interface YoupiProviderConfig {
  apiUrl: string;
  merchantId: string;
  apiKey: string;
  webhookSecret: string;
  /**
   * YouPI-PG docs explicitly warn that OBSERVED_SUCCESS is an un-reconciled SMS/email
   * observer alert, not a bank settlement. Keep false by default; only set true for
   * explicit test/low-risk auto-unlocking without CSV bank reconciliation.
   */
  allowObservedSuccess: boolean;
  toleranceMs?: number;
  fetchImpl?: typeof fetch;
  nowMs?: () => number;
}

const DEFAULT_YOUPI_TOLERANCE_MS = 2 * 60 * 60 * 1000; // 2 hours per YouPI-PG SDK retry window

function normalizeEpochMs(tsValue: number): number {
  return tsValue < 1e12 ? tsValue * 1000 : tsValue;
}

export function verifyYoupiWebhookSignature(params: {
  rawBody: string;
  headers: WebhookHeaders;
  secret: string;
  nowMs?: number;
  toleranceMs?: number;
}): { deliveryId?: string; timestampHeader?: string } {
  if (!params.secret) {
    throw new WebhookSignatureError("YOUPI_WEBHOOK_SECRET is not configured.");
  }

  const sigHeader = getWebhookHeader(params.headers, "x-gateway-signature");
  const timestampHeader = getWebhookHeader(params.headers, "x-gateway-timestamp");
  const deliveryId = getWebhookHeader(params.headers, "x-gateway-delivery-id");

  if (!sigHeader || !sigHeader.startsWith("sha256=")) {
    throw new WebhookSignatureError(
      "Missing or malformed X-Gateway-Signature header (expected sha256=<hex>)."
    );
  }

  const providedHex = sigHeader.slice("sha256=".length).trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(providedHex)) {
    throw new WebhookSignatureError("Invalid hex digest in X-Gateway-Signature.");
  }

  const providedBuf = Buffer.from(providedHex, "hex");
  const rawExpectedHex = crypto
    .createHmac("sha256", params.secret)
    .update(params.rawBody, "utf8")
    .digest("hex");
  const rawExpectedBuf = Buffer.from(rawExpectedHex, "hex");

  const matchesRaw =
    providedBuf.length === rawExpectedBuf.length &&
    crypto.timingSafeEqual(providedBuf, rawExpectedBuf);

  let matchesTimestamped = false;
  if (timestampHeader !== undefined) {
    const tsExpectedHex = crypto
      .createHmac("sha256", params.secret)
      .update(`${timestampHeader}.${params.rawBody}`, "utf8")
      .digest("hex");
    const tsExpectedBuf = Buffer.from(tsExpectedHex, "hex");
    matchesTimestamped =
      providedBuf.length === tsExpectedBuf.length &&
      crypto.timingSafeEqual(providedBuf, tsExpectedBuf);
  }

  if (!matchesRaw && !matchesTimestamped) {
    throw new WebhookSignatureError("YouPI-PG webhook signature mismatch.");
  }

  const nowMs = params.nowMs ?? Date.now();
  const tolerance = params.toleranceMs ?? DEFAULT_YOUPI_TOLERANCE_MS;

  if (timestampHeader !== undefined) {
    const tsNum = Number(timestampHeader);
    if (
      !Number.isFinite(tsNum) ||
      Math.abs(nowMs - normalizeEpochMs(tsNum)) > tolerance
    ) {
      throw new WebhookSignatureError(
        "X-Gateway-Timestamp is missing or outside tolerance window."
      );
    }
  }

  return { deliveryId, timestampHeader };
}

function mapYoupiEventType(
  eventName: string,
  parsed: Record<string, any>,
  allowObservedSuccess: boolean
): NormalizedWebhookEventType {
  const normalized = eventName.toUpperCase();
  const settlementState =
    typeof parsed.settlementState === "string"
      ? parsed.settlementState.toUpperCase()
      : undefined;

  switch (normalized) {
    case "RECONCILED":
      if (settlementState && settlementState !== "RECONCILED") {
        return "ignored";
      }
      return "paid";
    case "OBSERVED_SUCCESS":
      return allowObservedSuccess ? "paid" : "ignored";
    case "MANUAL_REVIEW":
    case "SUCCESS":
      // Per YouPI-PG docs: SUCCESS is COD/counter; never treat as UPI settlement
      return "ignored";
    case "FAILED":
    case "EXPIRED":
    case "CANCELLED":
      return "failed";
    default:
      return "ignored";
  }
}

export function normalizeYoupiWebhookPayload(params: {
  parsed: Record<string, any>;
  eventTypeOverride?: string;
  eventIdOverride?: string;
  allowObservedSuccess: boolean;
}): NormalizedWebhookEvent {
  const { parsed, allowObservedSuccess } = params;
  const eventType = String(
    parsed.event ?? params.eventTypeOverride ?? ""
  ).toUpperCase();
  const paymentId =
    typeof parsed.paymentId === "string" ? parsed.paymentId : undefined;

  const resolvedEventId =
    params.eventIdOverride ??
    (typeof parsed.deliveryId === "string" ? parsed.deliveryId : undefined) ??
    `${paymentId ?? "unknown"}:${eventType}`;

  const amountPaise =
    parsed.amountPaise !== undefined && Number.isFinite(Number(parsed.amountPaise))
      ? Math.round(Number(parsed.amountPaise))
      : typeof parsed.amount === "string" || typeof parsed.amount === "number"
      ? Math.round(Number(parsed.amount) * 100)
      : undefined;

  const metadata = (parsed.metadata ?? {}) as Record<string, any>;

  return {
    type: mapYoupiEventType(eventType, parsed, allowObservedSuccess),
    eventId: resolvedEventId,
    eventType,
    provider: "youpi",
    providerOrderId: paymentId,
    providerPaymentId: paymentId,
    internalOrderId:
      typeof parsed.orderId === "string"
        ? parsed.orderId
        : typeof metadata.order_id === "string"
        ? metadata.order_id
        : undefined,
    amount: amountPaise,
    currency:
      typeof parsed.currency === "string"
        ? parsed.currency.toUpperCase()
        : "INR",
    email:
      typeof parsed.customer?.email === "string"
        ? parsed.customer.email.toLowerCase()
        : undefined,
    raw: parsed,
  };
}

export class YoupiProvider implements PaymentProvider {
  public readonly name = "youpi" as const;
  public readonly supportedCurrencies = ["INR"] as const;
  private readonly config: YoupiProviderConfig;

  constructor(config?: Partial<YoupiProviderConfig>) {
    const rawUrl = config?.apiUrl ?? process.env.YOUPI_API_URL ?? "";
    this.config = {
      apiUrl: rawUrl.replace(/\/+$/, ""),
      merchantId: config?.merchantId ?? process.env.YOUPI_MERCHANT_ID ?? "",
      apiKey: config?.apiKey ?? process.env.YOUPI_API_KEY ?? "",
      webhookSecret: config?.webhookSecret ?? process.env.YOUPI_WEBHOOK_SECRET ?? "",
      allowObservedSuccess:
        config?.allowObservedSuccess ??
        process.env.YOUPI_ALLOW_OBSERVED_SUCCESS === "true",
      toleranceMs: config?.toleranceMs,
      fetchImpl: config?.fetchImpl ?? fetch,
      nowMs: config?.nowMs,
    };
  }

  isEnabled(): boolean {
    return Boolean(this.config.apiUrl && (this.config.apiKey || this.config.webhookSecret));
  }

  private buildAuthHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (this.config.merchantId) {
      headers["X-Merchant-Id"] = this.config.merchantId;
    }
    const secretOrKey = this.config.apiKey || this.config.webhookSecret;
    if (secretOrKey) {
      headers["X-Merchant-Key"] = secretOrKey;
    }
    return headers;
  }

  async createCheckout(input: CreateCheckoutInput): Promise<CreateCheckoutResult> {
    if (!this.isEnabled()) {
      throw new ProviderDisabledError("youpi");
    }

    if (input.currency !== "INR") {
      throw new Error(`YoupiProvider supports INR only; got ${input.currency}`);
    }

    const res = await (this.config.fetchImpl ?? fetch)(
      `${this.config.apiUrl}/api/v1/payments`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": input.orderId,
          ...this.buildAuthHeaders(),
        },
        body: JSON.stringify({
          orderId: input.orderId,
          amount: (input.amount / 100).toFixed(2),
          currency: "INR",
          returnUrl: input.successUrl,
          customer: {
            email: input.customerEmail,
          },
          metadata: {
            order_id: input.orderId,
            tier: input.tier,
            currency: "INR",
            ...input.metadata,
          },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(
        `YouPI-PG payment creation failed [HTTP ${res.status}]: ${errText}`
      );
    }

    const json = (await res.json()) as {
      paymentId: string;
      orderId: string;
      amount: string;
      amountPaise?: string | number;
      currency: string;
      status: string;
      checkoutUrl?: string;
    };

    if (!json.paymentId || !json.checkoutUrl) {
      throw new Error("YouPI-PG response missing paymentId or checkoutUrl.");
    }

    return {
      provider: "youpi",
      providerOrderId: json.paymentId,
      redirectUrl: json.checkoutUrl,
      checkoutPayload: json,
    };
  }

  /**
   * Server-side status inquiry (GET /api/v1/payments/{id}).
   * Used for diagnostics/reconciliation only; never replaces verified webhooks.
   */
  async fetchPaymentStatus(paymentId: string): Promise<{
    paymentId: string;
    orderId: string;
    status: string;
    verificationLevel?: number;
    amountPaise?: number;
  }> {
    if (!this.isEnabled()) {
      throw new ProviderDisabledError("youpi");
    }

    const res = await (this.config.fetchImpl ?? fetch)(
      `${this.config.apiUrl}/api/v1/payments/${encodeURIComponent(paymentId)}`,
      { headers: this.buildAuthHeaders() }
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(
        `YouPI-PG status fetch failed [HTTP ${res.status}]: ${errText}`
      );
    }

    const json = (await res.json()) as Record<string, any>;
    return {
      paymentId: String(json.paymentId ?? paymentId),
      orderId: String(json.orderId ?? ""),
      status: String(json.status ?? ""),
      verificationLevel:
        typeof json.verificationLevel === "number"
          ? json.verificationLevel
          : undefined,
      amountPaise:
        json.amountPaise !== undefined ? Number(json.amountPaise) : undefined,
    };
  }

  async handleWebhook(
    rawBody: string,
    headers: WebhookHeaders
  ): Promise<NormalizedWebhookEvent> {
    const { deliveryId, timestampHeader } = verifyYoupiWebhookSignature({
      rawBody,
      headers,
      secret: this.config.webhookSecret,
      nowMs: this.config.nowMs ? this.config.nowMs() : undefined,
      toleranceMs: this.config.toleranceMs,
    });

    let parsed: Record<string, any>;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      throw new WebhookSignatureError("Invalid JSON payload in YouPI-PG webhook.");
    }

    const nowMs = this.config.nowMs ? this.config.nowMs() : Date.now();
    const tolerance = this.config.toleranceMs ?? DEFAULT_YOUPI_TOLERANCE_MS;

    if (parsed.timestamp !== undefined && parsed.timestamp !== null) {
      const bodyTs = Number(parsed.timestamp);
      if (
        !Number.isFinite(bodyTs) ||
        Math.abs(nowMs - normalizeEpochMs(bodyTs)) > tolerance
      ) {
        throw new WebhookSignatureError(
          "YouPI-PG webhook body timestamp outside tolerance window."
        );
      }
      if (
        timestampHeader !== undefined &&
        String(timestampHeader).trim() !== String(parsed.timestamp).trim()
      ) {
        throw new WebhookSignatureError(
          "X-Gateway-Timestamp header does not match payload timestamp."
        );
      }
    }

    const headerEvent = getWebhookHeader(headers, "x-gateway-event");
    return normalizeYoupiWebhookPayload({
      parsed,
      eventTypeOverride: headerEvent,
      eventIdOverride: deliveryId,
      allowObservedSuccess: this.config.allowObservedSuccess,
    });
  }
}
