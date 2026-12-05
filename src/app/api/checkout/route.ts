import { AnalyticsEventType, MembershipTier, OrderStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  AttributionSchema,
  CONSENT_COOKIE_NAME,
  sanitizeLandingPath,
} from "@/lib/analytics/attribution";
import { recordAnalyticsEvent } from "@/lib/analytics/events";
import { prisma } from "@/lib/db";
import {
  detectRegionPaymentHint,
  getPaymentProvider,
  getServerTierPrice,
  ProviderDisabledError,
  TierPriceNotFoundError,
  toPrismaProvider,
} from "@/lib/payments";
import { checkSlidingMemoryRateLimit, getClientIp } from "@/lib/rate-limit";
import { maintenanceJsonResponseIfActive } from "@/lib/settings";

const CheckoutRequestSchema = z.object({
  tier: z.nativeEnum(MembershipTier),
  provider: z.enum(["dodo", "razorpay"]),
  currency: z.enum(["USD", "INR"]).optional(),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .toLowerCase(),
  digitalWaiverAccepted: z.boolean().optional(),
  anonSessionId: z.string().trim().max(80).optional(),
  attribution: AttributionSchema.optional(),
});

export async function POST(req: NextRequest) {
  try {
    const maint = await maintenanceJsonResponseIfActive();
    if (maint) return maint;

    const ip = getClientIp(req);
    const ipLimit = checkSlidingMemoryRateLimit({
      key: `checkout:ip:${ip}`,
      limit: 15,
      windowMs: 60 * 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "Too many checkout attempts from this IP. Please try again later." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = CheckoutRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid checkout request." },
        { status: 400 }
      );
    }

    const { tier, provider: providerName, email } = parsed.data;
    const regionHint = detectRegionPaymentHint(req.headers);

    if (providerName !== regionHint.suggestedMethod) {
      return NextResponse.json(
        {
          error:
            regionHint.suggestedMethod === "razorpay"
              ? "Only Indian checkout (INR via Razorpay) is available in India."
              : "Only international checkout (USD via Dodo Payments) is available in your region.",
        },
        { status: 400 }
      );
    }

    const expectedCurrency = regionHint.suggestedCurrency;
    const currency = parsed.data.currency ?? expectedCurrency;

    if (currency !== expectedCurrency) {
      return NextResponse.json(
        {
          error: `Provider "${providerName}" only accepts ${expectedCurrency}.`,
        },
        { status: 400 }
      );
    }

    const provider = getPaymentProvider(providerName);
    if (!provider.isEnabled()) {
      return NextResponse.json(
        { error: `Payment provider "${providerName}" is currently unavailable.` },
        { status: 400 }
      );
    }

    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentEmailOrders = await prisma.order.count({
      where: {
        customerEmail: email,
        createdAt: { gte: oneHourAgo },
      },
    });
    if (recentEmailOrders >= 10) {
      return NextResponse.json(
        { error: "Too many pending orders for this email. Please try again later." },
        { status: 429 }
      );
    }

    // Never trust amount from client; look up active price in tier_prices
    const price = await getServerTierPrice(tier, currency);

    const user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: { email },
    });

    const consentGranted =
      req.cookies.get(CONSENT_COOKIE_NAME)?.value === "granted";
    const attr = consentGranted ? parsed.data.attribution : undefined;
    const anonSessionId = consentGranted ? parsed.data.anonSessionId : undefined;

    const pendingOrder = await prisma.order.create({
      data: {
        userId: user.id,
        customerEmail: email,
        provider: toPrismaProvider(providerName),
        tier,
        amount: price.amount,
        currency: price.currency,
        status: OrderStatus.PENDING,
        utmSource: attr?.utmSource ?? null,
        utmMedium: attr?.utmMedium ?? null,
        utmCampaign: attr?.utmCampaign ?? null,
        referrerDomain: attr?.referrerDomain ?? null,
        landingPage: sanitizeLandingPath(attr?.landingPage) ?? null,
        metadata: {
          digitalWaiverAccepted: Boolean(parsed.data.digitalWaiverAccepted),
          ...(anonSessionId ? { anonSessionId } : {}),
        },
      },
    });

    if (consentGranted && anonSessionId) {
      await recordAnalyticsEvent({
        eventType: AnalyticsEventType.CHECKOUT_STARTED,
        anonSessionId,
        path: "/checkout",
        attribution: attr,
        metadata: {
          tier,
          currency: price.currency,
          provider: providerName,
        },
      }).catch(() => {});
    }

    const appUrl = (process.env.APP_URL ?? req.nextUrl.origin).replace(/\/+$/, "");
    const successUrl = `${appUrl}/checkout/success?orderId=${encodeURIComponent(
      pendingOrder.id
    )}`;
    const cancelUrl = `${appUrl}/#pricing`;

    try {
      const session = await provider.createCheckout({
        orderId: pendingOrder.id,
        tier,
        currency: price.currency,
        amount: price.amount,
        customerEmail: email,
        successUrl,
        cancelUrl,
      });

      await prisma.order.update({
        where: { id: pendingOrder.id },
        data: {
          providerOrderId: session.providerOrderId,
        },
      });

      return NextResponse.json({
        orderId: pendingOrder.id,
        provider: session.provider,
        providerOrderId: session.providerOrderId,
        redirectUrl: session.redirectUrl,
        checkoutPayload: session.checkoutPayload,
      });
    } catch (providerErr) {
      await prisma.order.update({
        where: { id: pendingOrder.id },
        data: { status: OrderStatus.FAILED },
      });
      throw providerErr;
    }
  } catch (err) {
    if (err instanceof TierPriceNotFoundError || err instanceof ProviderDisabledError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[checkout] Error creating checkout session:", err);
    return NextResponse.json(
      { error: "Unable to initiate checkout right now. Please try again." },
      { status: 502 }
    );
  }
}
