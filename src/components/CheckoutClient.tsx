"use client";

import { useState } from "react";
import { ArrowRight, Check, Globe2, Lock, Smartphone } from "lucide-react";
import { MembershipTier } from "@prisma/client";
import { getStoredFirstTouchAttribution } from "@/lib/analytics/client";
import { formatCurrencyAmount } from "@/lib/email/templates";
import type { TierPriceTable } from "@/lib/payments/pricing";
import { computeDiscountPercent, type OfferSettings } from "@/lib/settings";

interface CheckoutClientProps {
  prices: TierPriceTable;
  initialTier: MembershipTier;
  initialMethod: "dodo" | "razorpay";
  initialEmail?: string;
  regionHintSource: string;
  offer?: OfferSettings;
}

interface RazorpaySuccessResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutInstance {
  open: () => void;
  on?: (event: string, cb: () => void) => void;
}

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(true), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CheckoutClient({
  prices,
  initialTier,
  initialMethod,
  initialEmail = "",
  regionHintSource,
  offer,
}: CheckoutClientProps) {
  const [tier, setTier] = useState<MembershipTier>(initialTier);
  const method = initialMethod;
  const [email, setEmail] = useState(initialEmail);
  const [waiverAccepted, setWaiverAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const currency = method === "razorpay" ? "INR" : "USD";
  const amountMinor = prices[tier][currency];
  const formattedPrice = formatCurrencyAmount(amountMinor, currency);
  const selectedCompareMinor = offer?.offerEnabled
    ? offer.compareAt[tier === MembershipTier.PRO ? "PRO" : "STARTER"][currency]
    : null;
  const selectedDiscountPct = computeDiscountPercent(
    selectedCompareMinor,
    amountMinor
  );

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!waiverAccepted) {
      setError(
        "Please confirm immediate digital delivery acknowledgement before continuing."
      );
      return;
    }

    setLoading(true);
    try {
      const { anonSessionId, attribution } = getStoredFirstTouchAttribution();
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tier,
          provider: method,
          currency,
          email,
          digitalWaiverAccepted: true,
          anonSessionId,
          attribution,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to start checkout.");
        setLoading(false);
        return;
      }

      if (data.provider === "razorpay" && data.checkoutPayload?.razorpayOrderId) {
        const loaded = await loadRazorpayScript();
        const RazorpayCtor = (
          window as unknown as {
            Razorpay?: new (opts: Record<string, unknown>) => RazorpayCheckoutInstance;
          }
        ).Razorpay;

        if (!loaded || !RazorpayCtor) {
          setError(
            "Unable to load Razorpay Checkout. Please disable any script blocker and try again."
          );
          setLoading(false);
          return;
        }

        const payload = data.checkoutPayload as {
          keyId: string;
          razorpayOrderId: string;
          amount: number;
          currency: string;
          prefillEmail?: string;
        };

        const rzp = new RazorpayCtor({
          key: payload.keyId,
          amount: payload.amount,
          currency: payload.currency,
          name: "CitrusLabs",
          description: `CitrusLabs ${tier === MembershipTier.PRO ? "Pro Vault" : "Starter"}`,
          order_id: payload.razorpayOrderId,
          prefill: {
            email: payload.prefillEmail ?? email,
          },
          theme: {
            color: "#FF5416",
          },
          handler: async (rzpResponse: RazorpaySuccessResponse) => {
            try {
              const verifyRes = await fetch("/api/payments/razorpay/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  orderId: data.orderId,
                  razorpay_payment_id: rzpResponse.razorpay_payment_id,
                  razorpay_order_id: rzpResponse.razorpay_order_id,
                  razorpay_signature: rzpResponse.razorpay_signature,
                }),
              });
              if (!verifyRes.ok) {
                const verifyErr = await verifyRes.json().catch(() => ({}));
                setError(
                  verifyErr.error ??
                    "Payment signature verification failed. Please contact support with your Order ID if funds were debited."
                );
                setLoading(false);
                return;
              }
            } catch {
              // Fall back to success poller, which waits on server webhook.
            }
            window.location.href = `/checkout/success?orderId=${encodeURIComponent(
              data.orderId
            )}`;
          },
          modal: {
            ondismiss: () => {
              setLoading(false);
            },
          },
        });
        rzp.on?.("payment.failed", () => {
          setError("Payment was declined or failed. Please try again.");
          setLoading(false);
        });
        rzp.open();
        return;
      }

      if (data.redirectUrl) {
        window.location.href = data.redirectUrl;
        return;
      }

      window.location.href = `/checkout/success?orderId=${encodeURIComponent(
        data.orderId
      )}`;
    } catch {
      setError("Network error while creating checkout session.");
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleCheckout}
      className="grid gap-8 lg:grid-cols-12"
    >
      <div className="space-y-6 lg:col-span-7">
        {/* Step 1: Select Tier */}
        <div className="rounded-[24px] border border-white/[0.08] bg-[#141414] p-6">
          <p className="text-xs font-medium text-[#FF5A1F]">Step 1 · Plan</p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-white">
            Choose Your Membership Tier
          </h2>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(
              [
                {
                  id: MembershipTier.STARTER,
                  name: "Starter",
                  desc: "Curated fixed Starter collection + 6 samples",
                },
                {
                  id: MembershipTier.PRO,
                  name: "Pro Vault",
                  desc: "Every wallpaper + future drops + direct downloads",
                },
              ] as const
            ).map((opt) => {
              const active = tier === opt.id;
              const optAmount = prices[opt.id][currency];
              const priceLabel = formatCurrencyAmount(optAmount, currency);
              const optCompareMinor = offer?.offerEnabled
                ? offer.compareAt[opt.id === MembershipTier.PRO ? "PRO" : "STARTER"][currency]
                : null;
              const optDiscountPct = computeDiscountPercent(
                optCompareMinor,
                optAmount
              );
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTier(opt.id)}
                  className={`rounded-2xl border p-4 text-left transition-all ${
                    active
                      ? "border-[#FF5416] bg-[#FF5416]/10"
                      : "border-white/10 bg-[#0B0B0B] hover:border-white/25"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">
                      {opt.name}
                    </span>
                    <div className="flex items-baseline gap-1.5">
                      {optDiscountPct !== null && optCompareMinor !== null && (
                        <span className="text-xs text-neutral-500 line-through">
                          {formatCurrencyAmount(optCompareMinor, currency)}
                        </span>
                      )}
                      <span className="text-sm font-semibold text-[#FF7038]">
                        {priceLabel}
                      </span>
                    </div>
                  </div>
                  {optDiscountPct !== null && (
                    <span className="mt-1 inline-block rounded-full border border-[#FF5416]/35 bg-[#FF5416]/15 px-2 py-0.5 text-[10px] font-semibold text-[#FF885C]">
                      {offer?.offerBadge} · Save {optDiscountPct}%
                    </span>
                  )}
                  <p className="mt-1.5 text-xs text-neutral-400">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Region-Matched Payment Method & Currency */}
        <div className="rounded-[24px] border border-white/[0.08] bg-[#141414] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#FF5A1F]">
                Step 2 · Payment Method
              </p>
              <h2 className="mt-1 text-xl font-semibold tracking-tight text-white">
                {method === "razorpay"
                  ? "Indian Checkout via Razorpay (INR)"
                  : "International Checkout (USD)"}
              </h2>
            </div>
            <span className="text-[11px] text-neutral-500">
              {regionHintSource === "default"
                ? "Standard region pricing"
                : "Matched automatically for your location"}
            </span>
          </div>

          <div className="mt-4">
            {method === "razorpay" ? (
              <div className="flex w-full items-start gap-3.5 rounded-2xl border border-[#FF5416] bg-[#FF5416]/10 p-4 text-left">
                <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-[#FF5416]" />
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">
                      UPI, Cards, NetBanking &amp; Wallets (India)
                    </span>
                    <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] font-medium text-neutral-200">
                      INR
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-neutral-400">
                    Processed securely in INR by Razorpay (supports GPay, PhonePe,
                    Paytm UPI, Indian Debit/Credit Cards, and NetBanking).
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex w-full items-start gap-3.5 rounded-2xl border border-[#FF5416] bg-[#FF5416]/10 p-4 text-left">
                <Globe2 className="mt-0.5 h-5 w-5 shrink-0 text-[#FF5416]" />
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">
                      Card, Apple Pay, Google Pay, PayPal (International)
                    </span>
                    <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] font-medium text-neutral-200">
                      USD
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-neutral-400">
                    Processed by Dodo Payments as Merchant of Record (your card
                    or bank statement may display Dodo Payments).
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Step 3: Buyer Email & Digital Delivery Waiver */}
        <div className="rounded-[24px] border border-white/[0.08] bg-[#141414] p-6">
          <p className="text-xs font-medium text-[#FF5A1F]">
            Step 3 · Account Email
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-white">
            Where Should We Activate Access?
          </h2>
          <p className="mt-1 text-xs text-neutral-400">
            We bind your membership and order receipt to this email. Register or
            sign in with this same email to download.
          </p>

          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@domain.com"
            aria-label="Account email address"
            className="mt-4 h-12 w-full rounded-full border border-white/15 bg-[#0B0B0B] px-5 text-sm text-white placeholder:text-neutral-500 focus:border-[#FF5416] focus:outline-none"
          />

          <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl border border-white/[0.08] bg-[#0B0B0B] p-4 text-xs leading-relaxed text-neutral-300">
            <input
              type="checkbox"
              checked={waiverAccepted}
              onChange={(e) => setWaiverAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-white/30 accent-[#FF5416]"
            />
            <span>
              I request immediate access to digital wallpaper downloads upon
              verified payment and acknowledge that once digital delivery begins,
              I waive the 14-day EU statutory right of withdrawal.
            </span>
          </label>
        </div>
      </div>

      {/* Summary Panel */}
      <div className="lg:col-span-5">
        <div className="sticky top-6 rounded-[26px] border border-white/[0.08] bg-[#151515] p-7">
          <span className="text-xs font-medium text-[#FF5A1F]">
            Order Summary
          </span>
          <h3 className="mt-2 text-2xl font-semibold tracking-tight text-white">
            CitrusLabs {tier === MembershipTier.PRO ? "Pro Vault" : "Starter"}
          </h3>

          <div className="mt-6 space-y-3 border-y border-white/[0.08] py-5 text-sm">
            <div className="flex justify-between text-neutral-300">
              <span>Billing type</span>
              <span>One-time payment</span>
            </div>
            <div className="flex justify-between text-neutral-300">
              <span>Gateway</span>
              <span>
                {method === "dodo"
                  ? "Dodo Payments (MoR)"
                  : "Razorpay (UPI, Cards, NetBanking)"}
              </span>
            </div>
            {selectedDiscountPct !== null && selectedCompareMinor !== null && (
              <>
                <div className="flex justify-between text-neutral-400">
                  <span>Regular price</span>
                  <span className="line-through">
                    {formatCurrencyAmount(selectedCompareMinor, currency)}
                  </span>
                </div>
                <div className="flex justify-between text-[#FF7038]">
                  <span>{offer?.offerBadge}</span>
                  <span>
                    -{selectedDiscountPct}% (
                    {formatCurrencyAmount(
                      selectedCompareMinor - amountMinor,
                      currency
                    )}
                    )
                  </span>
                </div>
              </>
            )}
            <div className="flex justify-between text-base font-semibold text-white">
              <span>Total due ({currency})</span>
              <span>{formattedPrice}</span>
            </div>
          </div>

          <ul className="mt-5 space-y-2.5 text-xs text-neutral-300">
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-[#FF5416]" />
              <span>Access granted only after server-verified webhook</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-[#FF5416]" />
              <span>5 calibrated sizes per artwork</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-[#FF5416]" />
              <span>Personal-use licence</span>
            </li>
          </ul>

          {error && (
            <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="group mt-6 inline-flex h-12 w-full items-center justify-between rounded-full bg-[#FF5416] pl-5 pr-2 text-sm font-semibold text-white transition-colors hover:bg-[#FF672F] disabled:opacity-60"
          >
            <span>
              {loading
                ? "Creating Checkout Session..."
                : `Continue to Pay ${formattedPrice}`}
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#FF5416] transition-transform group-hover:translate-x-0.5">
              <ArrowRight className="h-4 w-4" />
            </span>
          </button>

          <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-neutral-500">
            <Lock className="h-3 w-3 text-[#FF5416]" />
            <span>Prices verified server-side · No recurring billing</span>
          </p>
          <p className="mt-2 text-center text-[11px] text-neutral-500">
            By continuing, you agree to our{" "}
            <a href="/terms" className="underline hover:text-neutral-300">
              Terms
            </a>
            ,{" "}
            <a href="/refund-policy" className="underline hover:text-neutral-300">
              Refund Policy
            </a>
            , and{" "}
            <a href="/licence" className="underline hover:text-neutral-300">
              Personal-Use Licence
            </a>
            .
          </p>
        </div>
      </div>
    </form>
  );
}
