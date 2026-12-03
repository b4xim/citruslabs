import { MembershipTier, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";
import { SupportedCurrency } from "./types";

export class TierPriceNotFoundError extends Error {
  constructor(tier: MembershipTier, currency: string) {
    super(`No active price configured for tier ${tier} in ${currency}.`);
    this.name = "TierPriceNotFoundError";
  }
}

export async function getServerTierPrice(
  tier: MembershipTier,
  currency: SupportedCurrency,
  db: Pick<PrismaClient, "tierPrice"> = prisma
): Promise<{ tier: MembershipTier; currency: SupportedCurrency; amount: number }> {
  const row = await db.tierPrice.findUnique({
    where: {
      tier_currency: {
        tier,
        currency,
      },
    },
  });

  if (!row || !row.active) {
    throw new TierPriceNotFoundError(tier, currency);
  }

  return {
    tier: row.tier,
    currency: row.currency as SupportedCurrency,
    amount: row.amount,
  };
}

export type TierPriceTable = {
  STARTER: { USD: number; INR: number };
  PRO: { USD: number; INR: number };
};

export const DEFAULT_TIER_PRICES: TierPriceTable = {
  STARTER: { USD: 900, INR: 49900 },
  PRO: { USD: 2400, INR: 149900 },
};

export async function getActiveTierPricesTable(
  db: Pick<PrismaClient, "tierPrice"> = prisma
): Promise<TierPriceTable> {
  const table: TierPriceTable = {
    STARTER: { ...DEFAULT_TIER_PRICES.STARTER },
    PRO: { ...DEFAULT_TIER_PRICES.PRO },
  };

  try {
    const rows = await db.tierPrice.findMany({
      where: { active: true },
    });
    for (const row of rows) {
      if (row.currency === "USD" || row.currency === "INR") {
        table[row.tier][row.currency] = row.amount;
      }
    }
  } catch {
    // Fallback to defaults if DB is unreachable during cold build
  }

  return table;
}
