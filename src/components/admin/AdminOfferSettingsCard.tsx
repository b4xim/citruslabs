"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Flame, Loader2, Save, Sparkles, Tag, X } from "lucide-react";
import { formatCurrencyAmount } from "@/lib/email/templates";
import type { TierPriceTable } from "@/lib/payments/pricing";
import {
  computeDiscountPercent,
  DEFAULT_OFFER_BADGE,
  DEFAULT_OFFER_BANNER_TEXT,
  type OfferSettings,
} from "@/lib/settings";

interface AdminOfferSettingsCardProps {
  apiBasePath: string;
  initialOffer: OfferSettings;
  actualPrices: TierPriceTable;
}

function minorToInputString(minor: number | null | undefined): string {
  if (typeof minor !== "number" || minor <= 0) return "";
  const major = minor / 100;
  return Number.isInteger(major) ? String(major) : major.toFixed(2);
}

function inputStringToMinor(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100);
}

export function AdminOfferSettingsCard({
  apiBasePath,
  initialOffer,
  actualPrices,
}: AdminOfferSettingsCardProps) {
  const router = useRouter();
  const [offerEnabled, setOfferEnabled] = useState(initialOffer.offerEnabled);
  const [offerBadge, setOfferBadge] = useState(initialOffer.offerBadge);
  const [offerBannerText, setOfferBannerText] = useState(
    initialOffer.offerBannerText
  );
  const [starterUsdInput, setStarterUsdInput] = useState(() =>
    minorToInputString(initialOffer.compareAt.STARTER.USD)
  );
  const [proUsdInput, setProUsdInput] = useState(() =>
    minorToInputString(initialOffer.compareAt.PRO.USD)
  );
  const [starterInrInput, setStarterInrInput] = useState(() =>
    minorToInputString(initialOffer.compareAt.STARTER.INR)
  );
  const [proInrInput, setProInrInput] = useState(() =>
    minorToInputString(initialOffer.compareAt.PRO.INR)
  );

  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const starterUsdMinor = inputStringToMinor(starterUsdInput);
  const proUsdMinor = inputStringToMinor(proUsdInput);
  const starterInrMinor = inputStringToMinor(starterInrInput);
  const proInrMinor = inputStringToMinor(proInrInput);

  const starterUsdPct = computeDiscountPercent(
    starterUsdMinor,
    actualPrices.STARTER.USD
  );
  const proUsdPct = computeDiscountPercent(proUsdMinor, actualPrices.PRO.USD);
  const starterInrPct = computeDiscountPercent(
    starterInrMinor,
    actualPrices.STARTER.INR
  );
  const proInrPct = computeDiscountPercent(proInrMinor, actualPrices.PRO.INR);

  function applyEarlybirdPreset() {
    setStatus(null);
    setOfferEnabled(true);
    if (!offerBadge.trim()) setOfferBadge(DEFAULT_OFFER_BADGE);
    if (!offerBannerText.trim()) setOfferBannerText(DEFAULT_OFFER_BANNER_TEXT);
    setStarterUsdInput("15");
    setProUsdInput("39");
    setStarterInrInput("799");
    setProInrInput("2499");
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setStatus(null);
    setSaving(true);
    try {
      const res = await fetch(`${apiBasePath}/settings/offer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          offerEnabled,
          offerBadge,
          offerBannerText,
          starterCompareUsd: starterUsdMinor,
          proCompareUsd: proUsdMinor,
          starterCompareInr: starterInrMinor,
          proCompareInr: proInrMinor,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus({
          type: "error",
          text: data.error ?? "Failed to update offer settings.",
        });
        return;
      }
      setStatus({
        type: "ok",
        text: data.offer?.offerEnabled
          ? "Promotional offer & top orange banner are now LIVE."
          : "Promotional offer disabled. Standard pricing restored.",
      });
      router.refresh();
    } catch {
      setStatus({ type: "error", text: "Network error saving offer settings." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      id="promo-offer"
      className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#1B1B1B] text-[#FF7038]">
            <Tag className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              Promotional Offer &amp; Top Banner
            </h2>
            <p className="text-xs text-neutral-400">
              Show crossed-out compare-at prices (e.g. $15 → $9) and a closable
              top orange urgency banner without changing your billed gateway
              prices.
            </p>
          </div>
        </div>

        <span
          className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
            offerEnabled
              ? "border-[#FF5416]/40 bg-[#FF5416]/15 text-[#FF885C]"
              : "border-white/15 bg-[#1B1B1B] text-neutral-400"
          }`}
        >
          {offerEnabled ? "OFFER ACTIVE" : "OFFER OFF"}
        </span>
      </div>

      {/* Live Banner Preview */}
      <div className="mt-5">
        <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-neutral-500">
          Top Banner Preview
        </p>
        <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0B0B0B]">
          {offerEnabled && offerBannerText.trim() ? (
            <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#E54208] via-[#FF5416] to-[#FF6A2E] px-3 py-2 text-xs text-white">
              <div className="flex min-w-0 items-center gap-2">
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-semibold uppercase">
                  <Flame className="h-3 w-3" />
                  <span>{offerBadge.trim() || DEFAULT_OFFER_BADGE}</span>
                </span>
                <span className="truncate font-medium">
                  {offerBannerText.trim()}
                </span>
              </div>
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-black/20">
                <X className="h-3 w-3" />
              </span>
            </div>
          ) : (
            <p className="px-4 py-3 text-xs text-neutral-500">
              Banner hidden while Offer Active is turned off.
            </p>
          )}
        </div>
      </div>

      <form onSubmit={handleSave} className="mt-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex flex-1 cursor-pointer items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#0B0B0B] p-4">
            <div>
              <p className="text-xs font-medium text-white">
                Enable Offer &amp; Top Orange Banner
              </p>
              <p className="mt-0.5 text-[11px] text-neutral-400">
                Displays inflated compare-at prices on Pricing &amp; Checkout
                and pins the closable top orange bar on the public storefront.
              </p>
            </div>
            <input
              type="checkbox"
              checked={offerEnabled}
              onChange={(e) => setOfferEnabled(e.target.checked)}
              className="h-5 w-5 shrink-0 accent-[#FF5416]"
            />
          </label>

          <button
            type="button"
            onClick={applyEarlybirdPreset}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-[#1B1B1B] px-3.5 text-xs font-medium text-neutral-200 hover:border-[#FF5416]/60 hover:text-white"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#FF7038]" />
            Fill Earlybird Preset
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-neutral-300">
              Offer Badge Label
            </label>
            <input
              type="text"
              maxLength={48}
              value={offerBadge}
              onChange={(e) => setOfferBadge(e.target.value)}
              placeholder={DEFAULT_OFFER_BADGE}
              className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-neutral-300">
              Top Orange Banner Copy
            </label>
            <input
              type="text"
              maxLength={180}
              value={offerBannerText}
              onChange={(e) => setOfferBannerText(e.target.value)}
              placeholder={DEFAULT_OFFER_BANNER_TEXT}
              className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
            />
          </div>
        </div>

        {/* Compare-At Prices */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-medium text-neutral-300">
              Starter Compare-At (USD $)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={starterUsdInput}
              onChange={(e) => setStarterUsdInput(e.target.value)}
              placeholder="15"
              className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-neutral-500">
              Charged: {formatCurrencyAmount(actualPrices.STARTER.USD, "USD")}
              {starterUsdPct !== null
                ? ` · Shows Save ${starterUsdPct}%`
                : " · Enter > 9 to show cut"}
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-300">
              Pro Compare-At (USD $)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={proUsdInput}
              onChange={(e) => setProUsdInput(e.target.value)}
              placeholder="39"
              className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-neutral-500">
              Charged: {formatCurrencyAmount(actualPrices.PRO.USD, "USD")}
              {proUsdPct !== null
                ? ` · Shows Save ${proUsdPct}%`
                : " · Enter > 24 to show cut"}
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-300">
              Starter Compare-At (INR ₹)
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={starterInrInput}
              onChange={(e) => setStarterInrInput(e.target.value)}
              placeholder="799"
              className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-neutral-500">
              Charged: {formatCurrencyAmount(actualPrices.STARTER.INR, "INR")}
              {starterInrPct !== null
                ? ` · Shows Save ${starterInrPct}%`
                : " · Enter > 499 to show cut"}
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-300">
              Pro Compare-At (INR ₹)
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={proInrInput}
              onChange={(e) => setProInrInput(e.target.value)}
              placeholder="2499"
              className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-neutral-500">
              Charged: {formatCurrencyAmount(actualPrices.PRO.INR, "INR")}
              {proInrPct !== null
                ? ` · Shows Save ${proInrPct}%`
                : " · Enter > 1499 to show cut"}
            </p>
          </div>
        </div>

        {status && (
          <p
            className={`rounded-xl border p-3 text-xs ${
              status.type === "ok"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-red-500/30 bg-red-500/10 text-red-300"
            }`}
          >
            {status.text}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#FF5416] px-4 text-xs font-semibold text-white hover:bg-[#FF672F] disabled:opacity-60"
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Save className="h-3.5 w-3.5" />
          )}
          Save Offer Settings
        </button>
      </form>
    </section>
  );
}
