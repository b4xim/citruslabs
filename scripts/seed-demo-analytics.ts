import "dotenv/config";
import {
  AnalyticsEventType,
  DeliveryMethod,
  MembershipTier,
  OrderStatus,
  PaymentProvider,
  PrismaClient,
  WebhookEventStatus,
} from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding demo users, orders, attribution events, and downloads...");

  const files = await prisma.wallpaperFile.findMany({ take: 8 });
  if (files.length === 0) {
    throw new Error("Run `npm run db:seed` first so wallpapers and files exist.");
  }

  const channels = [
    { source: "pinterest", medium: "social", campaign: "oil-paint-drop" },
    { source: "reddit", medium: "community", campaign: "ultrawide-showcase" },
    { source: "youtube", medium: "video", campaign: "desk-setup" },
    { source: "", medium: "", campaign: "" },
  ];

  const demoUsers = [
    { email: "alice.intl@example.com", tier: MembershipTier.PRO, provider: PaymentProvider.DODO, currency: "USD", amount: 2400 },
    { email: "rahul.in@example.com", tier: MembershipTier.PRO, provider: PaymentProvider.YOUPI, currency: "INR", amount: 149900 },
    { email: "claire.uk@example.com", tier: MembershipTier.STARTER, provider: PaymentProvider.DODO, currency: "USD", amount: 900 },
    { email: "priya.in@example.com", tier: MembershipTier.STARTER, provider: PaymentProvider.YOUPI, currency: "INR", amount: 49900 },
    { email: "scraper.outlier@example.com", tier: MembershipTier.PRO, provider: PaymentProvider.DODO, currency: "USD", amount: 2400 },
  ];

  for (let i = 0; i < demoUsers.length; i++) {
    const item = demoUsers[i];
    const ch = channels[i % channels.length];
    const user = await prisma.user.upsert({
      where: { email: item.email },
      update: {},
      create: { email: item.email, emailVerified: new Date() },
    });

    const daysAgo = (i + 1) * 2;
    const paidAt = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
    const anonId = `demo-anon-${i + 1}`;

    const order = await prisma.order.upsert({
      where: {
        provider_providerOrderId: {
          provider: item.provider,
          providerOrderId: `demo_ord_${i + 1}`,
        },
      },
      update: {},
      create: {
        userId: user.id,
        customerEmail: item.email,
        provider: item.provider,
        providerOrderId: `demo_ord_${i + 1}`,
        providerPaymentId: `demo_pay_${i + 1}`,
        tier: item.tier,
        amount: item.amount,
        currency: item.currency,
        status: OrderStatus.PAID,
        paidAt,
        createdAt: paidAt,
        utmSource: ch.source || null,
        utmMedium: ch.medium || null,
        utmCampaign: ch.campaign || null,
        referrerDomain: ch.source ? `${ch.source}.com` : null,
        landingPage: "/",
      },
    });

    await prisma.entitlement.upsert({
      where: { userId_tier: { userId: user.id, tier: item.tier } },
      update: { revokedAt: null },
      create: { userId: user.id, tier: item.tier, orderId: order.id, grantedAt: paidAt },
    });

    await prisma.emailSignup.upsert({
      where: { email: `lead.${i + 1}@example.com` },
      update: {},
      create: {
        email: `lead.${i + 1}@example.com`,
        utmSource: ch.source || null,
        utmMedium: ch.medium || null,
        utmCampaign: ch.campaign || null,
        referrerDomain: ch.source ? `${ch.source}.com` : null,
        landingPage: "/gallery",
        createdAt: paidAt,
      },
    });

    await prisma.analyticsEvent.createMany({
      data: [
        {
          eventType: AnalyticsEventType.PAGE_VIEW,
          anonSessionId: anonId,
          path: "/",
          utmSource: ch.source || null,
          referrerDomain: ch.source ? `${ch.source}.com` : null,
          landingPage: "/",
          createdAt: paidAt,
        },
        {
          eventType: AnalyticsEventType.SIGNUP,
          anonSessionId: anonId,
          path: "/",
          utmSource: ch.source || null,
          referrerDomain: ch.source ? `${ch.source}.com` : null,
          landingPage: "/",
          createdAt: paidAt,
        },
        {
          eventType: AnalyticsEventType.CHECKOUT_STARTED,
          anonSessionId: anonId,
          path: "/checkout",
          utmSource: ch.source || null,
          referrerDomain: ch.source ? `${ch.source}.com` : null,
          landingPage: "/",
          createdAt: paidAt,
        },
        {
          eventType: AnalyticsEventType.PURCHASE,
          anonSessionId: anonId,
          path: "/checkout/success",
          utmSource: ch.source || null,
          referrerDomain: ch.source ? `${ch.source}.com` : null,
          landingPage: "/",
          createdAt: paidAt,
        },
      ],
    });

    const dlCount = item.email.startsWith("scraper") ? 36 : 4;
    for (let d = 0; d < dlCount; d++) {
      await prisma.download.create({
        data: {
          userId: user.id,
          fileId: files[d % files.length].id,
          ip: item.email.startsWith("scraper") ? `198.51.100.${(d % 5) + 1}` : "203.0.113.10",
          deliveryMethod: d % 4 === 0 ? DeliveryMethod.EMAIL : DeliveryMethod.DIRECT,
          timestamp: new Date(Date.now() - d * 30 * 60 * 1000),
        },
      });
    }
  }

  // Create 1 sample failed webhook event + 1 sample failed email + 1 rate limit hit
  await prisma.webhookEvent.upsert({
    where: {
      provider_eventId: {
        provider: PaymentProvider.DODO,
        eventId: "demo_failed_evt_1",
      },
    },
    update: {},
    create: {
      provider: PaymentProvider.DODO,
      eventId: "demo_failed_evt_1",
      eventType: "payment.succeeded",
      status: WebhookEventStatus.FAILED,
      error: "Demo transient failure (safe to click Re-process)",
      payload: {
        type: "payment.succeeded",
        data: { payment_id: "demo_pay_1", total_amount: 2400, currency: "USD" },
      },
    },
  });

  await prisma.emailLog.create({
    data: {
      toEmail: "bounced@example.com",
      subject: "Your CitrusLabs Pro Vault membership is confirmed",
      provider: "smtp",
      status: "failed",
      error: "550 5.1.1 Mailbox does not exist (demo)",
    },
  });

  await prisma.rateLimitHit.create({
    data: {
      scope: "download_daily",
      actorKey: "demo-scraper-user",
      ip: "198.51.100.1",
    },
  });

  console.log("Demo analytics data seeded successfully.");
}

main()
  .catch((err) => {
    console.error("Demo seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
