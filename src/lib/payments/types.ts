import { MembershipTier, PaymentProvider as PrismaPaymentProvider } from "@prisma/client";

export type PaymentProviderName = "dodo" | "youpi" | "razorpay";
export type SupportedCurrency = "USD" | "INR";

export type WebhookHeaders =
  | Headers
  | Record<string, string | string[] | undefined>;

export interface CreateCheckoutInput {
  orderId: string;
  tier: MembershipTier;
  currency: SupportedCurrency;
  /** Price in minor currency units (cents for USD, paise for INR), computed server-side from tier_prices */
  amount: number;
  customerEmail: string;
  successUrl: string;
  cancelUrl: string;
  metadata?: Record<string, string>;
}

export interface CreateCheckoutResult {
  provider: PaymentProviderName;
  providerOrderId: string;
  redirectUrl?: string;
  checkoutPayload?: Record<string, unknown>;
}

export type NormalizedWebhookEventType =
  | "paid"
  | "refunded"
  | "disputed"
  | "failed"
  | "ignored";

export interface NormalizedWebhookEvent {
  type: NormalizedWebhookEventType;
  eventId: string;
  eventType: string;
  provider: PaymentProviderName;
  providerOrderId?: string;
  providerPaymentId?: string;
  internalOrderId?: string;
  amount?: number;
  currency?: string;
  email?: string;
  raw: unknown;
}

export interface PaymentProvider {
  readonly name: PaymentProviderName;
  readonly supportedCurrencies: ReadonlyArray<SupportedCurrency>;
  isEnabled(): boolean;
  createCheckout(input: CreateCheckoutInput): Promise<CreateCheckoutResult>;
  handleWebhook(
    rawBody: string,
    headers: WebhookHeaders
  ): Promise<NormalizedWebhookEvent>;
}

export class WebhookSignatureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebhookSignatureError";
  }
}

export class ProviderDisabledError extends Error {
  constructor(provider: PaymentProviderName) {
    super(`Payment provider "${provider}" is disabled.`);
    this.name = "ProviderDisabledError";
  }
}

export function toPrismaProvider(
  name: PaymentProviderName
): PrismaPaymentProvider {
  switch (name) {
    case "dodo":
      return PrismaPaymentProvider.DODO;
    case "youpi":
      return PrismaPaymentProvider.YOUPI;
    case "razorpay":
      return PrismaPaymentProvider.RAZORPAY;
  }
}

export function fromPrismaProvider(
  provider: PrismaPaymentProvider
): PaymentProviderName {
  switch (provider) {
    case PrismaPaymentProvider.DODO:
      return "dodo";
    case PrismaPaymentProvider.YOUPI:
      return "youpi";
    case PrismaPaymentProvider.RAZORPAY:
      return "razorpay";
  }
}

export function getWebhookHeader(
  headers: WebhookHeaders,
  name: string
): string | undefined {
  const target = name.toLowerCase();
  if (typeof (headers as Headers).get === "function") {
    return (headers as Headers).get(target) ?? undefined;
  }
  const record = headers as Record<string, string | string[] | undefined>;
  for (const [k, v] of Object.entries(record)) {
    if (k.toLowerCase() === target) {
      return Array.isArray(v) ? v[0] : v;
    }
  }
  return undefined;
}
