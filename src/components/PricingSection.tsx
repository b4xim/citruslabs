"use client";

import { useState } from "react";
import { Check, Globe2, Smartphone, Sparkles } from "lucide-react";
import { PillButton } from "@/components/PillButton";
import { formatCurrencyAmount } from "@/lib/email/templates";
import type { TierPriceTable } from "@/lib/payments/pricing";

interface PricingSectionProps {
  prices: TierPriceTable;
  defaultMethod: "dodo" | "youpi";
}

export function PricingSection({ prices, defaultMethod }: PricingSectionProps) {
  const [method, setMethod] = useState<"dodo" | "youpi">(defaultMethod);
  const currency = method === "youpi" ? "INR" : "USD";

  const starterFormatted = formatCurrencyAmount(
    prices.STARTER[currency],
    currency
  );
  const proFormatted = formatCurrencyAmount(prices.PRO[currency], currency);

  return (
    <section id="pricing" className="mx-auto max-w-6xl px-6 pt-28 sm:pt-36 lg:max-w-[1440px] lg:px-10 2xl:max-w-[1640px]">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-medium text-[#FF5A1F]">Pricing</p>
        <h2 className="mt-3 text-4xl font-semibold leading-[1.06] tracking-[-0.03em] text-white sm:text-5xl">
          Simple Packages for Every Setup
        </h2>
        <p className="mt-3 text-sm text-neutral-400">
          One-time payments. No subscriptions. Personal-use licence included.
        </p>

        {/* Non-blocking Payment Method & Currency Selector */}
        <div className="mt-7 inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-white/10 bg-[#141414] p-1.5">
          <button
            type="button"
            onClick={() => setMethod("dodo")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition-all ${
              method === "dodo"
                ? "bg-[#FF5416] text-white"
                : "text-neutral-300 hover:text-white"
            }`}
          >
            <Globe2 className="h-3.5 w-3.5" />
            <span>Card, Apple Pay, Google Pay, PayPal (USD)</span>
          </button>
          <button
            type="button"
            onClick={() => setMethod("youpi")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition-all ${
              method === "youpi"
                ? "bg-[#FF5416] text-white"
                : "text-neutral-300 hover:text-white"
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>UPI / India (INR)</span>
          </button>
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
            <span className="text-xs font-medium text-neutral-400">
              Starter
            </span>
            <div className="mt-3 flex items-baseline gap-1.5">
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
              href={`/checkout?tier=STARTER&method=${method}`}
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
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-white/85">
                Pro Vault
              </span>
              <span className="rounded-full bg-white/20 px-3 py-0.5 text-[11px] font-semibold text-white backdrop-blur-md">
                Popular
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-4xl font-semibold tracking-tight text-white">
                {proFormatted}
              </span>
              <span className="text-xs text-white/80">
                / one-time · {currency}
              </span>
            </div>
            <p className="mt-2 text-xs text-white/85">
              Full archive access, all future drops, and instant email send.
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
                <span>“Email me this wallpaper” delivery</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-white" />
                <span>Favourites, Vault search &amp; download log</span>
              </li>
            </ul>
          </div>

          <div className="mt-8">
            <PillButton
              href={`/checkout?tier=PRO&method=${method}`}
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
          : "Indian UPI purchases (INR) are processed directly via our self-hosted UPI payment gateway (YouPI-PG)."}
      </p>
    </section>
  );
}
