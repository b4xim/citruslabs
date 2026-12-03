import { AnalyticsEventType, OrderStatus, PaymentProvider as PrismaPaymentProvider, Prisma, PrismaClient, WebhookEventStatus } from "@prisma/client";
import { recordAnalyticsEvent } from "@/lib/analytics/events";
import { prisma } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { buildOrderConfirmationEmail } from "@/lib/email/templates";
import { normalizeDodoWebhookPayload } from "./dodo";
import { grantEntitlement, handleOrderReversal, RefundPolicy } from "./entitlements";
import { normalizeRazorpayWebhookPayload } from "./razorpay";
import { getPaymentProvider } from "./registry";
import { normalizeYoupiWebhookPayload } from "./youpi";
import {
  NormalizedWebhookEvent,
  PaymentProvider,
  PaymentProviderName,
  ProviderDisabledError,
  toPrismaProvider,
  WebhookHeaders,
} from "./types";

export interface ProcessWebhookResult {
  duplicate: boolean;
  webhookEventId: string;
  status: "processed" | "ignored" | "failed";
  orderId?: string;
  shouldSendConfirmationEmail?: boolean;
  error?: string;
}

function isUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "P2002"
  );
}

async function resolveOrderForEvent(
  db: PrismaClient,
  event: NormalizedWebhookEvent
) {
  const prismaProvider = toPrismaProvider(event.provider);

  if (event.internalOrderId) {
    const byId = await db.order.findUnique({
      where: { id: event.internalOrderId },
    });
    if (byId) return byId;
  }

  if (event.providerPaymentId) {
    const byPay = await db.order.findUnique({
      where: {
        provider_providerPaymentId: {
          provider: prismaProvider,
          providerPaymentId: event.providerPaymentId,
        },
      },
    });
    if (byPay) return byPay;
  }

  if (event.providerOrderId) {
    const byOrder = await db.order.findUnique({
      where: {
        provider_providerOrderId: {
          provider: prismaProvider,
          providerOrderId: event.providerOrderId,
        },
      },
    });
    if (byOrder) return byOrder;
  }

  return null;
}

export async function processVerifiedWebhookEvent(params: {
  event: NormalizedWebhookEvent;
  db?: PrismaClient;
  refundPolicy?: RefundPolicy;
  sendEmailFn?: typeof sendEmail;
}): Promise<ProcessWebhookResult> {
  const db = params.db ?? prisma;
  const { event } = params;
  const prismaProvider = toPrismaProvider(event.provider);

  let webhookRow = await db.webhookEvent.findUnique({
    where: {
      provider_eventId: {
        provider: prismaProvider,
        eventId: event.eventId,
      },
    },
  });

  if (
    webhookRow &&
    (webhookRow.status === WebhookEventStatus.PROCESSED ||
      webhookRow.status === WebhookEventStatus.IGNORED)
  ) {
    return {
      duplicate: true,
      webhookEventId: webhookRow.id,
      status: "ignored",
    };
  }

  if (!webhookRow) {
    try {
      webhookRow = await db.webhookEvent.create({
        data: {
          provider: prismaProvider,
          eventId: event.eventId,
          eventType: event.eventType,
          payload: event.raw as Prisma.InputJsonValue,
          status: WebhookEventStatus.RECEIVED,
        },
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        const existing = await db.webhookEvent.findUnique({
          where: {
            provider_eventId: {
              provider: prismaProvider,
              eventId: event.eventId,
            },
          },
        });
        return {
          duplicate: true,
          webhookEventId: existing?.id ?? "",
          status: "ignored",
        };
      }
      throw err;
    }
  }

  try {
    if (event.type === "ignored") {
      await db.webhookEvent.update({
        where: { id: webhookRow.id },
        data: {
          status: WebhookEventStatus.IGNORED,
          processedAt: new Date(),
          error: null,
        },
      });
      return {
        duplicate: false,
        webhookEventId: webhookRow.id,
        status: "ignored",
      };
    }

    const order = await resolveOrderForEvent(db, event);
    if (!order) {
      throw new Error(
        `No matching order found for ${event.provider} event=${event.eventId} (orderId=${event.internalOrderId ?? "n/a"}, providerOrderId=${event.providerOrderId ?? "n/a"}, providerPaymentId=${event.providerPaymentId ?? "n/a"})`
      );
    }

    if (event.providerPaymentId && !order.providerPaymentId) {
      await db.order.update({
        where: { id: order.id },
        data: { providerPaymentId: event.providerPaymentId },
      });
    }

    let shouldSendConfirmationEmail = false;
    let newlyPaid = false;

    if (event.type === "paid") {
      if (event.currency && event.currency !== order.currency) {
        throw new Error(
          `Currency mismatch for order ${order.id}: expected ${order.currency}, got ${event.currency}`
        );
      }
      if (event.amount !== undefined && event.amount < order.amount) {
        throw new Error(
          `Amount underpayment for order ${order.id}: expected ${order.amount}, got ${event.amount}`
        );
      }
      const grant = await grantEntitlement(order.id, db);
      shouldSendConfirmationEmail = grant.shouldSendConfirmationEmail;
      newlyPaid = grant.granted && !grant.alreadyPaid;
    } else if (event.type === "failed") {
      if (order.status === OrderStatus.PENDING) {
        await db.order.update({
          where: { id: order.id },
          data: { status: OrderStatus.FAILED },
        });
      }
    } else if (event.type === "refunded" || event.type === "disputed") {
      await handleOrderReversal(order.id, event.type, {
        policy: params.refundPolicy,
        db,
      });
    }

    await db.webhookEvent.update({
      where: { id: webhookRow.id },
      data: {
        status: WebhookEventStatus.PROCESSED,
        processedAt: new Date(),
        error: null,
      },
    });

    if (newlyPaid && db === prisma) {
      const meta = (order.metadata ?? {}) as Record<string, unknown>;
      const anonSessionId =
        typeof meta.anonSessionId === "string"
          ? meta.anonSessionId
          : `ord_${order.id}`;
      recordAnalyticsEvent({
        eventType: AnalyticsEventType.PURCHASE,
        anonSessionId,
        path: "/checkout/success",
        attribution: {
          utmSource: order.utmSource ?? undefined,
          utmMedium: order.utmMedium ?? undefined,
          utmCampaign: order.utmCampaign ?? undefined,
          referrerDomain: order.referrerDomain ?? undefined,
          landingPage: order.landingPage ?? undefined,
        },
        metadata: {
          tier: order.tier,
          currency: order.currency,
          provider: event.provider,
        },
      }).catch(() => {});
    }

    if (shouldSendConfirmationEmail && params.sendEmailFn !== undefined) {
      const appUrl = process.env.APP_URL ?? "http://localhost:3000";
      const mail = buildOrderConfirmationEmail({
        orderId: order.id,
        tier: order.tier,
        amount: order.amount,
        currency: order.currency,
        provider: event.provider,
        appUrl,
      });
      await params.sendEmailFn({
        to: order.customerEmail,
        ...mail,
      });
    } else if (shouldSendConfirmationEmail && db === prisma) {
      const appUrl = process.env.APP_URL ?? "http://localhost:3000";
      const mail = buildOrderConfirmationEmail({
        orderId: order.id,
        tier: order.tier,
        amount: order.amount,
        currency: order.currency,
        provider: event.provider,
        appUrl,
      });
      sendEmail({ to: order.customerEmail, ...mail }).catch((mailErr) => {
        console.error(
          `[payments] Confirmation email failed for order ${order.id}:`,
          mailErr
        );
      });
    }

    return {
      duplicate: false,
      webhookEventId: webhookRow.id,
      status: "processed",
      orderId: order.id,
      shouldSendConfirmationEmail,
    };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    await db.webhookEvent.update({
      where: { id: webhookRow.id },
      data: {
        status: WebhookEventStatus.FAILED,
        error: errorMsg,
      },
    });

    return {
      duplicate: false,
      webhookEventId: webhookRow.id,
      status: "failed",
      error: errorMsg,
    };
  }
}

export async function receiveAndProcessWebhook(params: {
  providerName: PaymentProviderName;
  rawBody: string;
  headers: WebhookHeaders;
  provider?: PaymentProvider;
  db?: PrismaClient;
  refundPolicy?: RefundPolicy;
}): Promise<ProcessWebhookResult> {
  const provider = params.provider ?? getPaymentProvider(params.providerName);
  if (!provider.isEnabled()) {
    throw new ProviderDisabledError(params.providerName);
  }

  // Signature verification runs first; throws WebhookSignatureError if invalid
  const event = await provider.handleWebhook(params.rawBody, params.headers);

  return processVerifiedWebhookEvent({
    event,
    db: params.db,
    refundPolicy: params.refundPolicy,
  });
}

export async function replayFailedWebhookEvent(params: {
  webhookEventId: string;
  db?: PrismaClient;
  refundPolicy?: RefundPolicy;
  allowYoupiObservedSuccess?: boolean;
}): Promise<ProcessWebhookResult> {
  const db = params.db ?? prisma;
  const row = await db.webhookEvent.findUnique({
    where: { id: params.webhookEventId },
  });

  if (!row) {
    throw new Error(`Webhook event not found: ${params.webhookEventId}`);
  }

  if (row.status !== WebhookEventStatus.FAILED) {
    return {
      duplicate: true,
      webhookEventId: row.id,
      status: row.status === WebhookEventStatus.IGNORED ? "ignored" : "processed",
    };
  }

  const payload = (row.payload ?? {}) as Record<string, any>;
  let normalized: NormalizedWebhookEvent;

  switch (row.provider) {
    case PrismaPaymentProvider.DODO:
      normalized = normalizeDodoWebhookPayload(row.eventId, payload);
      break;
    case PrismaPaymentProvider.YOUPI:
      normalized = normalizeYoupiWebhookPayload({
        parsed: payload,
        eventTypeOverride: row.eventType,
        eventIdOverride: row.eventId,
        allowObservedSuccess:
          params.allowYoupiObservedSuccess ??
          process.env.YOUPI_ALLOW_OBSERVED_SUCCESS === "true",
      });
      break;
    case PrismaPaymentProvider.RAZORPAY:
      normalized = normalizeRazorpayWebhookPayload({
        parsed: payload,
        eventIdOverride: row.eventId,
      });
      break;
  }

  return processVerifiedWebhookEvent({
    event: normalized,
    db,
    refundPolicy: params.refundPolicy,
  });
}
