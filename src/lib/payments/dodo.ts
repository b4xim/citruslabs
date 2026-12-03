import crypto from "crypto";
import { MembershipTier } from "@prisma/client";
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

export interface DodoProviderConfig {
  apiKey: string;
  webhookSecret: string;
  mode: "test" | "live";
  productIds: Record<MembershipTier, string>;
  fetchImpl?: typeof fetch;
  nowMs?: () => number;
}

const DEFAULT_WEBHOOK_TOLERANCE_SECONDS = 300; // 5 minutes per Standard Webhooks

function decodeStandardWebhookSecret(secret: string): Buffer {
  if (secret.startsWith("whsec_")) {
    return Buffer.from(secret.slice("whsec_".length), "base64");
  }
  return Buffer.from(secret, "utf8");
}

export function verifyDodoWebhookSignature(params: {
  rawBody: string;
  headers: WebhookHeaders;
  secret: string;
  nowMs?: number;
  toleranceSeconds?: number;
}): { webhookId: string; timestamp: number } {
  if (!params.secret) {
    throw new WebhookSignatureError("DODO_WEBHOOK_SECRET is not configured.");
  }

  const webhookId = getWebhookHeader(params.headers, "webhook-id");
  const webhookTimestamp = getWebhookHeader(params.headers, "webhook-timestamp");
  const webhookSignature = getWebhookHeader(params.headers, "webhook-signature");

  if (!webhookId || !webhookTimestamp || !webhookSignature) {
    throw new WebhookSignatureError(
      "Missing required Standard Webhooks headers (webhook-id, webhook-timestamp, webhook-signature)."
    );
  }

  const tsSeconds = Number(webhookTimestamp);
  if (!Number.isInteger(tsSeconds)) {
    throw new WebhookSignatureError("Invalid webhook-timestamp header.");
  }

  const nowSeconds = Math.floor((params.nowMs ?? Date.now()) / 1000);
  const tolerance = params.toleranceSeconds ?? DEFAULT_WEBHOOK_TOLERANCE_SECONDS;
  if (Math.abs(nowSeconds - tsSeconds) > tolerance) {
    throw new WebhookSignatureError(
      "Webhook timestamp outside allowed tolerance window."
    );
  }

  const signingKey = decodeStandardWebhookSecret(params.secret);
  const signedContent = `${webhookId}.${webhookTimestamp}.${params.rawBody}`;
  const expectedBase64 = crypto
    .createHmac("sha256", signingKey)
    .update(signedContent, "utf8")
    .digest("base64");
  const expectedBuf = Buffer.from(expectedBase64, "utf8");

  const candidates = webhookSignature.trim().split(/\s+/);
  let matched = false;

  for (const candidate of candidates) {
    const [version, sigValue] = candidate.split(",", 2);
    if (version !== "v1" || !sigValue) continue;
    const providedBuf = Buffer.from(sigValue, "utf8");
    if (
      providedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      matched = true;
      break;
    }
  }

  if (!matched) {
    throw new WebhookSignatureError("Dodo webhook signature mismatch.");
  }

  return { webhookId, timestamp: tsSeconds };
}

function mapDodoEventType(eventType: string): NormalizedWebhookEventType {
  switch (eventType) {
    case "payment.succeeded":
      return "paid";
    case "payment.failed":
    case "payment.cancelled":
      return "failed";
    case "refund.succeeded":
      return "refunded";
    case "dispute.opened":
    case "dispute.lost":
    case "dispute.accepted":
    case "dispute.expired":
      return "disputed";
    default:
      return "ignored";
  }
}

export function normalizeDodoWebhookPayload(
  webhookId: string,
  parsed: Record<string, any>
): NormalizedWebhookEvent {
  const eventType = String(parsed.type ?? "");
  const data = (parsed.data ?? {}) as Record<string, any>;
  const metadata = (data.metadata ?? {}) as Record<string, any>;

  const rawAmount =
    typeof data.total_amount === "number"
      ? data.total_amount
      : typeof data.amount === "number"
      ? data.amount
      : undefined;

  return {
    type: mapDodoEventType(eventType),
    eventId: webhookId,
    eventType,
    provider: "dodo",
    providerOrderId:
      typeof data.checkout_session_id === "string"
        ? data.checkout_session_id
        : undefined,
    providerPaymentId:
      typeof data.payment_id === "string" ? data.payment_id : undefined,
    internalOrderId:
      typeof metadata.order_id === "string" ? metadata.order_id : undefined,
    amount: rawAmount,
    currency:
      typeof data.currency === "string" ? data.currency.toUpperCase() : undefined,
    email:
      typeof data.customer?.email === "string"
        ? data.customer.email.toLowerCase()
        : undefined,
    raw: parsed,
  };
}

export class DodoProvider implements PaymentProvider {
  public readonly name = "dodo" as const;
  public readonly supportedCurrencies = ["USD"] as const;
  private readonly config: DodoProviderConfig;

  constructor(config?: Partial<DodoProviderConfig>) {
    this.config = {
      apiKey: config?.apiKey ?? process.env.DODO_API_KEY ?? "",
      webhookSecret: config?.webhookSecret ?? process.env.DODO_WEBHOOK_SECRET ?? "",
      mode:
        config?.mode ??
        (process.env.DODO_MODE === "live" ? "live" : "test"),
      productIds: config?.productIds ?? {
        STARTER: process.env.DODO_STARTER_PRODUCT_ID ?? "",
        PRO: process.env.DODO_PRO_PRODUCT_ID ?? "",
      },
      fetchImpl: config?.fetchImpl ?? fetch,
      nowMs: config?.nowMs,
    };
  }

  isEnabled(): boolean {
    return Boolean(this.config.apiKey);
  }

  private getBaseUrl(): string {
    return this.config.mode === "live"
      ? "https://live.dodopayments.com"
      : "https://test.dodopayments.com";
  }

  async createCheckout(input: CreateCheckoutInput): Promise<CreateCheckoutResult> {
    if (!this.isEnabled()) {
      throw new ProviderDisabledError("dodo");
    }

    if (input.currency !== "USD") {
      throw new Error(`DodoProvider supports USD only; got ${input.currency}`);
    }

    const productId = this.config.productIds[input.tier];
    if (!productId) {
      throw new Error(
        `Missing Dodo product ID for tier ${input.tier} (DODO_${input.tier}_PRODUCT_ID).`
      );
    }

    const res = await (this.config.fetchImpl ?? fetch)(
      `${this.getBaseUrl()}/checkouts`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          product_cart: [{ product_id: productId, quantity: 1 }],
          customer: {
            email: input.customerEmail,
          },
          return_url: input.successUrl,
          metadata: {
            order_id: input.orderId,
            tier: input.tier,
            currency: input.currency,
            ...input.metadata,
          },
        }),
      }
    );

    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(
        `Dodo checkout creation failed [HTTP ${res.status}]: ${errorText}`
      );
    }

    const json = (await res.json()) as {
      session_id: string;
      checkout_url?: string | null;
      payment_id?: string | null;
    };

    if (!json.session_id) {
      throw new Error("Dodo checkout response missing session_id.");
    }

    return {
      provider: "dodo",
      providerOrderId: json.session_id,
      redirectUrl: json.checkout_url ?? undefined,
      checkoutPayload: json,
    };
  }

  async handleWebhook(
    rawBody: string,
    headers: WebhookHeaders
  ): Promise<NormalizedWebhookEvent> {
    const { webhookId } = verifyDodoWebhookSignature({
      rawBody,
      headers,
      secret: this.config.webhookSecret,
      nowMs: this.config.nowMs ? this.config.nowMs() : undefined,
    });

    let parsed: Record<string, any>;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      throw new WebhookSignatureError("Invalid JSON payload in Dodo webhook.");
    }

    return normalizeDodoWebhookPayload(webhookId, parsed);
  }
}
