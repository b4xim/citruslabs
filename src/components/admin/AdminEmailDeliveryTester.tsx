"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Mail,
  Send,
  Trash2,
} from "lucide-react";

type Scenario =
  | "order_success"
  | "payment_failed"
  | "simulate_delivery_failure";

interface AdminEmailDeliveryTesterProps {
  apiBasePath: string;
  adminEmail: string;
  configuredProvider: "resend" | "smtp" | "console";
  configuredFrom: string;
  hasTestLogs: boolean;
}

export function AdminEmailDeliveryTester({
  apiBasePath,
  adminEmail,
  configuredProvider,
  configuredFrom,
  hasTestLogs,
}: AdminEmailDeliveryTesterProps) {
  const router = useRouter();
  const [toEmail, setToEmail] = useState(adminEmail);
  const [scenario, setScenario] = useState<Scenario>("order_success");
  const [tier, setTier] = useState<"PRO" | "STARTER">("PRO");
  const [currency, setCurrency] = useState<"USD" | "INR">("USD");
  const [loading, setLoading] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [result, setResult] = useState<{
    kind: "success" | "failure";
    title: string;
    detail: string;
  } | null>(null);

  async function handleRunTest(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setResult(null);

    try {
      const res = await fetch(`${apiBasePath}/health/test-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toEmail,
          scenario,
          tier,
          currency,
        }),
      });
      const data = await res.json();

      if (scenario === "simulate_delivery_failure") {
        if (!res.ok) {
          setResult({
            kind: "failure",
            title: "Could not record simulated failure",
            detail: data.error ?? "Request failed.",
          });
        } else {
          setResult({
            kind: "failure",
            title: "Simulated failure logged to email_logs",
            detail: `${data.error} Check "Failed / Bounced Emails" below.`,
          });
        }
        router.refresh();
        return;
      }

      if (!res.ok) {
        setResult({
          kind: "failure",
          title: `Delivery Failed (${data.provider ?? configuredProvider})`,
          detail: data.error ?? "Email provider rejected the message.",
        });
        router.refresh();
        return;
      }

      const providerLabel =
        data.provider === "console"
          ? "CONSOLE (No RESEND_API_KEY / SMTP configured — logged locally only)"
          : `${String(data.provider).toUpperCase()}${
              data.messageId ? ` · ID: ${data.messageId}` : ""
            }`;

      setResult({
        kind: "success",
        title:
          scenario === "payment_failed"
            ? "Payment Failed Notice Sent"
            : "Order Confirmation (Success) Email Sent",
        detail: `Recipient: ${toEmail} · Provider: ${providerLabel}`,
      });
      router.refresh();
    } catch {
      setResult({
        kind: "failure",
        title: "Network Error",
        detail: "Could not reach the admin test-email endpoint.",
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleClearTestLogs() {
    setClearing(true);
    try {
      const res = await fetch(`${apiBasePath}/health/test-email`, {
        method: "DELETE",
      });
      if (res.ok) {
        const data = await res.json();
        setResult({
          kind: "success",
          title: "Cleared [TEST] email logs",
          detail: `Removed ${data.deletedCount ?? 0} test log entries from email_logs.`,
        });
        router.refresh();
      }
    } finally {
      setClearing(false);
    }
  }

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-[#FF5416]" />
            <h2 className="text-sm font-semibold text-white">
              Test Transactional Email Delivery
            </h2>
          </div>
          <p className="mt-1 text-xs text-neutral-400">
            Test receipt success emails, payment-failed notices, or simulated
            delivery failures (transactional only — never promotional).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span
            className={`rounded-full border px-3 py-1 font-medium ${
              configuredProvider === "console"
                ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
            }`}
          >
            Provider: {configuredProvider.toUpperCase()}
          </span>
          <span className="rounded-full border border-white/10 bg-[#0B0B0B] px-3 py-1 text-neutral-400">
            From: {configuredFrom}
          </span>
          {hasTestLogs && (
            <button
              type="button"
              disabled={clearing}
              onClick={handleClearTestLogs}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#0B0B0B] px-3 py-1 font-medium text-neutral-300 transition-colors hover:border-white/30 hover:text-white disabled:opacity-50"
            >
              <Trash2 className="h-3 w-3" />
              {clearing ? "Clearing..." : "Clear [TEST] Logs"}
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleRunTest} className="mt-5 space-y-4">
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <label
              htmlFor="test-email-recipient"
              className="block text-xs font-medium text-neutral-300"
            >
              Recipient Email
            </label>
            <input
              id="test-email-recipient"
              type="email"
              required
              value={toEmail}
              onChange={(e) => setToEmail(e.target.value)}
              placeholder="you@citruslabs.co"
              className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white placeholder:text-neutral-600 focus:border-[#FF5416] focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setToEmail(adminEmail)}
                className="rounded-full border border-white/10 bg-[#0B0B0B] px-2.5 py-0.5 text-neutral-400 hover:border-white/25 hover:text-white"
              >
                My Email
              </button>
              {configuredProvider === "resend" && (
                <>
                  <button
                    type="button"
                    onClick={() => setToEmail("delivered@resend.dev")}
                    className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-emerald-300 hover:bg-emerald-500/20"
                  >
                    delivered@resend.dev
                  </button>
                  <button
                    type="button"
                    onClick={() => setToEmail("bounced@resend.dev")}
                    className="rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-0.5 text-red-300 hover:bg-red-500/20"
                  >
                    bounced@resend.dev
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-4">
            <label
              htmlFor="test-email-scenario"
              className="block text-xs font-medium text-neutral-300"
            >
              Transactional Scenario
            </label>
            <select
              id="test-email-scenario"
              value={scenario}
              onChange={(e) => setScenario(e.target.value as Scenario)}
              className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
            >
              <option value="order_success">
                Order Confirmation (Success Email)
              </option>
              <option value="payment_failed">
                Payment Failed Notice (Failure Email)
              </option>
              <option value="simulate_delivery_failure">
                Simulate Delivery Error (Health Log Test)
              </option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:col-span-3">
            <div>
              <label
                htmlFor="test-email-tier"
                className="block text-xs font-medium text-neutral-300"
              >
                Tier
              </label>
              <select
                id="test-email-tier"
                value={tier}
                onChange={(e) => setTier(e.target.value as "PRO" | "STARTER")}
                disabled={scenario === "simulate_delivery_failure"}
                className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none disabled:opacity-50"
              >
                <option value="PRO">Pro Vault</option>
                <option value="STARTER">Starter</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="test-email-currency"
                className="block text-xs font-medium text-neutral-300"
              >
                Currency
              </label>
              <select
                id="test-email-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as "USD" | "INR")}
                disabled={scenario === "simulate_delivery_failure"}
                className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none disabled:opacity-50"
              >
                <option value="USD">USD (Dodo)</option>
                <option value="INR">INR (Razorpay)</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-[11px] text-neutral-500">
            Subjects are prefixed with <code className="text-neutral-300">[TEST]</code>{" "}
            and logged in <code className="text-neutral-300">email_logs</code>.
          </p>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#FF5416] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#FF672F] disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : scenario === "simulate_delivery_failure" ? (
              <AlertTriangle className="h-3.5 w-3.5" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            {loading
              ? "Running Test..."
              : scenario === "simulate_delivery_failure"
                ? "Simulate Delivery Failure"
                : "Send Test Email"}
          </button>
        </div>
      </form>

      {result && (
        <div
          className={`mt-4 flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
            result.kind === "success"
              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
              : "border-red-500/35 bg-red-500/10 text-red-200"
          }`}
        >
          {result.kind === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          )}
          <div>
            <p className="font-semibold">{result.title}</p>
            <p className="mt-0.5 text-[11px] opacity-90">{result.detail}</p>
          </div>
        </div>
      )}
    </section>
  );
}
