"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Clock, RefreshCw } from "lucide-react";
import { PillButton } from "@/components/PillButton";
import { formatCurrencyAmount } from "@/lib/email/templates";

interface OrderStatusPayload {
  orderId: string;
  provider: string;
  tier: "STARTER" | "PRO";
  amount: number;
  currency: string;
  status: "pending" | "paid" | "failed" | "refunded" | "disputed";
  paidAt: string | null;
}

interface OrderStatusPollerProps {
  orderId: string;
  initialData: OrderStatusPayload | null;
}

export function OrderStatusPoller({
  orderId,
  initialData,
}: OrderStatusPollerProps) {
  const [data, setData] = useState<OrderStatusPayload | null>(initialData);
  const [checking, setChecking] = useState(false);
  const [pollCount, setPollCount] = useState(0);

  const checkStatus = useCallback(async () => {
    setChecking(true);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(orderId)}/status`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const json = (await res.json()) as OrderStatusPayload;
        setData(json);
      }
    } finally {
      setChecking(false);
    }
  }, [orderId]);

  useEffect(() => {
    if (!data || data.status !== "pending") return;
    if (pollCount >= 18) return;

    const timer = setTimeout(async () => {
      await checkStatus();
      setPollCount((c) => c + 1);
    }, 2500);

    return () => clearTimeout(timer);
  }, [data, pollCount, checkStatus]);

  if (!data) {
    return (
      <div className="rounded-[26px] border border-white/10 bg-[#141414] p-8 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-red-400" />
        <h1 className="mt-4 text-2xl font-semibold text-white">
          Order Not Found
        </h1>
        <p className="mt-2 text-sm text-neutral-400">
          We couldn&apos;t locate order <code className="text-neutral-200">{orderId}</code>.
        </p>
        <div className="mt-6 flex justify-center">
          <PillButton href="/checkout" variant="orange">
            Return to Checkout
          </PillButton>
        </div>
      </div>
    );
  }

  const formattedAmount = formatCurrencyAmount(data.amount, data.currency);
  const tierLabel = data.tier === "PRO" ? "Pro Vault" : "Starter";

  if (data.status === "paid") {
    return (
      <div className="rounded-[26px] border border-emerald-500/30 bg-[#141414] p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-emerald-400">
              Webhook Verified
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Payment confirmed
            </h1>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-neutral-300">
          Your <strong>CitrusLabs {tierLabel}</strong> entitlement is active and a
          confirmation receipt has been sent to your checkout email.
        </p>

        <dl className="mt-6 grid gap-3 rounded-2xl border border-white/[0.08] bg-[#0B0B0B] p-5 text-xs sm:grid-cols-3">
          <div>
            <dt className="text-neutral-500">Order ID</dt>
            <dd className="mt-1 font-mono text-neutral-200">{data.orderId}</dd>
          </div>
          <div>
            <dt className="text-neutral-500">Amount Paid</dt>
            <dd className="mt-1 font-semibold text-white">
              {formattedAmount} {data.currency}
            </dd>
          </div>
          <div>
            <dt className="text-neutral-500">Provider</dt>
            <dd className="mt-1 uppercase text-neutral-200">{data.provider}</dd>
          </div>
        </dl>

        <div className="mt-7 flex flex-wrap gap-3">
          <PillButton href="/vault" variant="orange">
            Open Member Vault
          </PillButton>
          <PillButton href="/login?next=/vault" variant="dark">
            Sign In with Email
          </PillButton>
        </div>
      </div>
    );
  }

  if (data.status === "failed" || data.status === "refunded" || data.status === "disputed") {
    return (
      <div className="rounded-[26px] border border-red-500/30 bg-[#141414] p-8">
        <div className="flex items-center gap-3">
          <AlertCircle className="h-7 w-7 text-red-400" />
          <h1 className="text-2xl font-semibold text-white">
            Order status: {data.status}
          </h1>
        </div>
        <p className="mt-3 text-sm text-neutral-400">
          This payment is marked <strong>{data.status}</strong>. If funds were
          debited, please contact support with order ID{" "}
          <code className="text-neutral-200">{data.orderId}</code>.
        </p>
        <div className="mt-6">
          <PillButton href="/checkout" variant="white">
            Try Checkout Again
          </PillButton>
        </div>
      </div>
    );
  }

  // PENDING state — never grant access on client redirect!
  return (
    <div className="rounded-[26px] border border-white/10 bg-[#141414] p-8">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FF5416]/15 text-[#FF5416]">
          <Clock className="h-6 w-6 animate-pulse" />
        </div>
        <div>
          <p className="text-xs font-medium text-[#FF5A1F]">
            Awaiting Server Confirmation
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Payment still processing
          </h1>
        </div>
      </div>

      <p className="mt-4 text-sm leading-relaxed text-neutral-400">
        For security, CitrusLabs activates access only after receiving a verified
        server webhook from {data.provider === "youpi" ? "YouPI-PG (UPI reconciliation)" : "Dodo Payments"}.
        This page checks automatically every few seconds.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={() => {
            setPollCount(0);
            checkStatus();
          }}
          disabled={checking}
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#222222] px-5 py-2.5 text-xs font-medium text-white transition-colors hover:border-[#FF5416] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} />
          <span>{checking ? "Checking..." : "Check status again"}</span>
        </button>

        <span className="text-xs text-neutral-500">
          Order {data.orderId} · {formattedAmount} {data.currency}
        </span>
      </div>
    </div>
  );
}
