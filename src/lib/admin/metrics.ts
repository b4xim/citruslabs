import { OrderStatus } from "@prisma/client";
import { prisma } from "@/lib/db";

export interface SeparatedCurrencyTotals {
  usdMinor: number;
  usdOrders: number;
  inrMinor: number;
  inrOrders: number;
}

/**
 * Aggregates revenue strictly separated by currency (USD vs INR).
 * Currencies are never summed together.
 */
export function aggregateRevenueByCurrency(
  rows: Array<{ currency: string; amount: number; count?: number }>
): SeparatedCurrencyTotals {
  let usdMinor = 0;
  let usdOrders = 0;
  let inrMinor = 0;
  let inrOrders = 0;

  for (const row of rows) {
    const cur = row.currency.toUpperCase();
    const cnt = row.count ?? 1;
    if (cur === "USD") {
      usdMinor += row.amount;
      usdOrders += cnt;
    } else if (cur === "INR") {
      inrMinor += row.amount;
      inrOrders += cnt;
    }
  }

  return { usdMinor, usdOrders, inrMinor, inrOrders };
}

export type DateRangeKey = "today" | "7d" | "30d" | "90d" | "all";

export function resolvePeriodWindow(
  range: DateRangeKey,
  now: Date = new Date()
): {
  currentStart: Date | null;
  currentEnd: Date;
  previousStart: Date | null;
  previousEnd: Date | null;
} {
  if (range === "all") {
    return {
      currentStart: null,
      currentEnd: now,
      previousStart: null,
      previousEnd: null,
    };
  }

  const end = now;
  let currentStart: Date;

  if (range === "today") {
    currentStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const prevStart = new Date(currentStart.getTime() - 24 * 60 * 60 * 1000);
    return {
      currentStart,
      currentEnd: end,
      previousStart: prevStart,
      previousEnd: currentStart,
    };
  }

  const days = range === "7d" ? 7 : range === "90d" ? 90 : 30;
  const spanMs = days * 24 * 60 * 60 * 1000;
  currentStart = new Date(end.getTime() - spanMs);
  const previousStart = new Date(currentStart.getTime() - spanMs);

  return {
    currentStart,
    currentEnd: end,
    previousStart,
    previousEnd: currentStart,
  };
}

export function computePercentDelta(current: number, previous: number): number | null {
  if (previous === 0) {
    return current === 0 ? 0 : null;
  }
  return Math.round(((current - previous) / previous) * 100);
}

async function getPaidRevenueSince(since: Date | null): Promise<SeparatedCurrencyTotals> {
  const grouped = await prisma.order.groupBy({
    by: ["currency"],
    where: {
      status: OrderStatus.PAID,
      ...(since ? { paidAt: { gte: since } } : {}),
    },
    _sum: { amount: true },
    _count: { _all: true },
  });

  return aggregateRevenueByCurrency(
    grouped.map((g) => ({
      currency: g.currency,
      amount: g._sum.amount ?? 0,
      count: g._count._all,
    }))
  );
}

export async function getOverviewMetrics(range: DateRangeKey) {
  const now = new Date();
  const startOfTodayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const window = resolvePeriodWindow(range, now);
  const currentFilter = window.currentStart ? { gte: window.currentStart } : undefined;
  const prevFilter =
    window.previousStart && window.previousEnd
      ? { gte: window.previousStart, lt: window.previousEnd }
      : undefined;

  const [
    revToday,
    rev7d,
    rev30d,
    revAll,
    periodOrders,
    prevPeriodOrders,
    periodSignups,
    prevPeriodSignups,
    activeProUsers,
    periodDownloads,
    prevPeriodDownloads,
    periodReversals,
    storageAgg,
    rateLimitHits,
  ] = await Promise.all([
    getPaidRevenueSince(startOfTodayUtc),
    getPaidRevenueSince(sevenDaysAgo),
    getPaidRevenueSince(thirtyDaysAgo),
    getPaidRevenueSince(null),
    prisma.order.count({
      where: { status: OrderStatus.PAID, ...(currentFilter ? { paidAt: currentFilter } : {}) },
    }),
    prevFilter
      ? prisma.order.count({
          where: { status: OrderStatus.PAID, paidAt: prevFilter },
        })
      : Promise.resolve(0),
    prisma.emailSignup.count({
      where: currentFilter ? { createdAt: currentFilter } : undefined,
    }),
    prevFilter
      ? prisma.emailSignup.count({ where: { createdAt: prevFilter } })
      : Promise.resolve(0),
    prisma.entitlement.count({
      where: { tier: "PRO", revokedAt: null },
    }),
    prisma.download.count({
      where: currentFilter ? { timestamp: currentFilter } : undefined,
    }),
    prevFilter
      ? prisma.download.count({ where: { timestamp: prevFilter } })
      : Promise.resolve(0),
    prisma.order.count({
      where: {
        status: { in: [OrderStatus.REFUNDED, OrderStatus.DISPUTED] },
        ...(currentFilter ? { updatedAt: currentFilter } : {}),
      },
    }),
    prisma.wallpaperFile.aggregate({ _sum: { sizeBytes: true } }),
    prisma.rateLimitHit.count({
      where: currentFilter ? { createdAt: currentFilter } : undefined,
    }),
  ]);

  return {
    revenueWindows: {
      today: revToday,
      sevenDays: rev7d,
      thirtyDays: rev30d,
      allTime: revAll,
    },
    kpis: {
      orders: {
        current: periodOrders,
        previous: prevPeriodOrders,
        deltaPct: prevFilter ? computePercentDelta(periodOrders, prevPeriodOrders) : null,
      },
      signups: {
        current: periodSignups,
        previous: prevPeriodSignups,
        deltaPct: prevFilter ? computePercentDelta(periodSignups, prevPeriodSignups) : null,
      },
      downloads: {
        current: periodDownloads,
        previous: prevPeriodDownloads,
        deltaPct: prevFilter ? computePercentDelta(periodDownloads, prevPeriodDownloads) : null,
      },
      activeProUsers,
      refundsAndDisputes: periodReversals,
      storageBytesUsed: storageAgg._sum.sizeBytes ?? 0,
      rateLimitHits,
    },
  };
}
