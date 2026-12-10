import { Check, Globe2, Smartphone, Sparkles } from "lucide-react";
import { PillButton } from "@/components/PillButton";
import { formatCurrencyAmount } from "@/lib/email/templates";
import type { TierPriceTable } from "@/lib/payments/pricing";
import { computeDiscountPercent, type OfferSettings } from "@/lib/settings";

interface PricingSectionProps {
  prices: TierPriceTable;
  defaultMethod: "dodo" | "razorpay";
  offer?: OfferSettings;
}

export function PricingSection({
  prices,
  defaultMethod,
  offer,
}: PricingSectionProps) {
  const method = defaultMethod;
  const currency = method === "razorpay" ? "INR" : "USD";

  const starterFormatted = formatCurrencyAmount(
    prices.STARTER[currency],
    currency
  );
  const proFormatted = formatCurrencyAmount(prices.PRO[currency], currency);

  const starterCompareMinor = offer?.offerEnabled
    ? offer.compareAt.STARTER[currency]
    : null;
  const starterDiscountPct = computeDiscountPercent(
    starterCompareMinor,
    prices.STARTER[currency]
  );

  const proCompareMinor = offer?.offerEnabled
    ? offer.compareAt.PRO[currency]
    : null;
  const proDiscountPct = computeDiscountPercent(
    proCompareMinor,
    prices.PRO[currency]
  );

  return (
    <section id="pricing" className="mx-auto max-w-6xl px-6 pt-28 sm:pt-36 lg:max-w-[1800px] lg:px-12 xl:px-16">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-medium text-[#FF5A1F]">Pricing</p>
        <h2 className="mt-3 text-4xl font-semibold leading-[1.06] tracking-[-0.03em] text-white sm:text-5xl">
          Simple Packages for Every Setup
        </h2>
        <p className="mt-3 text-sm text-neutral-400">
          One-time payments. No subscriptions. Personal-use licence included.
        </p>

        {/* Automatic Region Payment & Currency Badge */}
        <div className="mt-7 inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#141414] px-4 py-2 text-xs font-medium text-neutral-200">
          {method === "razorpay" ? (
            <>
              <Smartphone className="h-3.5 w-3.5 text-[#FF5416]" />
              <span>India Pricing · UPI, Cards, NetBanking (INR ₹)</span>
            </>
          ) : (
            <>
              <Globe2 className="h-3.5 w-3.5 text-[#FF5416]" />
              <span>International Pricing · Card, Apple Pay, Google Pay, PayPal (USD $)</span>
            </>
          )}
        </div>
      </div>

      <div className="mt-10 grid gap-5 lg:grid-cols-3">
        {/* Free Sample */}
        <div className="studio-card flex flex-col justify-between rounded-[26px] p-7">
          <div>
            <span className="text-xs font-medium text-neutral-400">
              Sample Pack
            </span>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-4xl font-semibold tracking-tight text-white">
                {currency === "INR" ? "₹0" : "$0"}
              </span>
              <span className="text-xs text-neutral-500">/ forever</span>
            </div>
            <p className="mt-2 text-xs text-neutral-400">
              Test the texture across your own screens before buying.
            </p>

            <ul className="mt-7 space-y-3 border-t border-white/[0.08] pt-6 text-sm text-neutral-300">
              <li className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 text-[#FF5416]" />
                <span>6 curated sample wallpapers</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-[#FF5416]" />
                <span>All 5 display aspect ratios</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-[#FF5416]" />
                <span>Public gallery colour &amp; tag filters</span>
              </li>
            </ul>
          </div>

          <div className="mt-8">
            <PillButton href="/#sample-pack" variant="dark" className="w-full">
              Get Sample Pack
            </PillButton>
          </div>
        </div>

        {/* Starter */}
        <div className="studio-card flex flex-col justify-between rounded-[26px] p-7">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-neutral-400">
                Starter
              </span>
              {starterDiscountPct !== null && (
                <span className="rounded-full border border-[#FF5416]/40 bg-[#FF5416]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#FF885C]">
                  {offer?.offerBadge} · Save {starterDiscountPct}%
                </span>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-baseline gap-2">
              {starterDiscountPct !== null && starterCompareMinor !== null && (
                <span className="text-xl font-medium text-neutral-500 line-through">
                  {formatCurrencyAmount(starterCompareMinor, currency)}
                </span>
              )}
              <span className="text-4xl font-semibold tracking-tight text-white">
                {starterFormatted}
              </span>
              <span className="text-xs text-neutral-500">
                / one-time · {currency}
              </span>
            </div>
            <p className="mt-2 text-xs text-neutral-400">
              Essential curated collection for desktop and phone.
            </p>

            <ul className="mt-7 space-y-3 border-t border-white/[0.08] pt-6 text-sm text-neutral-300">
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-[#FF5416]" />
                <span>Curated Starter set + Free Samples</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-[#FF5416]" />
                <span>4K 16:9, 21:9, 9:16, iPad &amp; Lock Screen</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-[#FF5416]" />
                <span>Expiring private high-res downloads</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-[#FF5416]" />
                <span>Personal-use licence</span>
              </li>
            </ul>
          </div>

          <div className="mt-8">
            <PillButton
              href="/checkout?tier=STARTER"
              variant="dark"
              className="w-full"
            >
              Get Starter ({starterFormatted})
            </PillButton>
          </div>
        </div>

        {/* Pro Vault — Vibrant Orange Gradient Card */}
        <div className="pro-gradient-card flex flex-col justify-between rounded-[26px] p-7 shadow-[0_24px_80px_-20px_rgba(255,84,22,0.45)]">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-white/85">
                Pro Vault
              </span>
              <span className="rounded-full bg-white/20 px-3 py-0.5 text-[11px] font-semibold text-white backdrop-blur-md">
                {proDiscountPct !== null
                  ? `${offer?.offerBadge} · Save ${proDiscountPct}%`
                  : "Popular"}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap items-baseline gap-2">
              {proDiscountPct !== null && proCompareMinor !== null && (
                <span className="text-xl font-medium text-white/65 line-through">
                  {formatCurrencyAmount(proCompareMinor, currency)}
                </span>
              )}
              <span className="text-4xl font-semibold tracking-tight text-white">
                {proFormatted}
              </span>
              <span className="text-xs text-white/80">
                / one-time · {currency}
              </span>
            </div>
            <p className="mt-2 text-xs text-white/85">
              Full archive access, all future drops, and instant direct
              downloads.
            </p>

            <ul className="mt-7 space-y-3 border-t border-white/20 pt-6 text-sm text-white">
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-white" />
                <span>Every wallpaper in the archive</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-white" />
                <span>All 5 device resolutions per piece</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-white" />
                <span>Direct private signed downloads</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-white" />
                <span>Favourites, Vault search &amp; download log</span>
              </li>
            </ul>
          </div>

          <div className="mt-8">
            <PillButton
              href="/checkout?tier=PRO"
              variant="white"
              className="w-full"
            >
              Unlock Pro Vault ({proFormatted})
            </PillButton>
          </div>
        </div>
      </div>

      <p className="mt-5 text-center text-xs text-neutral-500">
        {method === "dodo"
          ? "International purchases (USD) are processed by Dodo Payments as Merchant of Record."
          : "Indian purchases (INR) are processed securely via Razorpay (UPI, Cards, NetBanking, Wallets)."}
      </p>
    </section>
  );
}
