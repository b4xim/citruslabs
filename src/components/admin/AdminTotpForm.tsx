"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound, ShieldCheck } from "lucide-react";

export function AdminTotpForm({
  apiBasePath,
  uiBasePath,
  totpEnabled,
  email,
}: {
  apiBasePath: string;
  uiBasePath: string;
  totpEnabled: boolean;
  email: string;
}) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [setupData, setSetupData] = useState<{
    qrDataUrl: string;
    manualSecret: string;
  } | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (totpEnabled) return;
    fetch(`${apiBasePath}/auth/totp-setup`, { method: "POST" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.qrDataUrl) setSetupData(d);
      })
      .catch(() => {});
  }, [totpEnabled, apiBasePath]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch(`${apiBasePath}/auth/totp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Verification failed.");
        setLoading(false);
        return;
      }

      if (Array.isArray(data.recoveryCodes) && data.recoveryCodes.length > 0) {
        setRecoveryCodes(data.recoveryCodes);
        setLoading(false);
        return;
      }

      router.push(uiBasePath);
      router.refresh();
    } catch {
      setError("Network error.");
      setLoading(false);
    }
  }

  if (recoveryCodes) {
    return (
      <div className="space-y-5">
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-200">
          <p className="font-semibold">Two-factor authentication enabled.</p>
          <p className="mt-1">
            Save these single-use recovery codes somewhere offline. They will not
            be shown again.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-[#0B0B0B] p-4 font-mono text-xs text-white">
          {recoveryCodes.map((rc) => (
            <div key={rc} className="rounded bg-[#161616] px-2.5 py-1.5 text-center">
              {rc}
            </div>
          ))}
        </div>

        <Link
          href={uiBasePath}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FF5416] text-sm font-semibold text-white hover:bg-[#FF672F]"
        >
          <span>Continue to Admin Dashboard</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <p className="text-xs text-neutral-400">
        Signed in as <span className="text-white">{email}</span>
      </p>

      {!totpEnabled && setupData && (
        <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0B0B0B] p-4 text-center">
          <p className="text-xs font-medium text-[#FF7038]">
            Mandatory First-Time TOTP Setup
          </p>
          <img
            src={setupData.qrDataUrl}
            alt="Scan with authenticator app"
            className="mx-auto rounded-lg bg-white p-2"
          />
          <p className="text-[11px] text-neutral-400">
            Scan with your authenticator app, or enter secret manually:
          </p>
          <code className="block break-all rounded bg-[#151515] px-2 py-1.5 font-mono text-[11px] text-neutral-200">
            {setupData.manualSecret}
          </code>
        </div>
      )}

      <div>
        <label
          htmlFor="totp-code"
          className="block text-xs font-medium text-neutral-300"
        >
          {totpEnabled
            ? "Authenticator 6-digit code (or recovery code)"
            : "Enter 6-digit code to confirm setup"}
        </label>
        <div className="relative mt-2">
          <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
          <input
            id="totp-code"
            type="text"
            required
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={totpEnabled ? "123456 or ABCD-EFGH" : "123456"}
            className="h-11 w-full rounded-xl border border-white/15 bg-[#0B0B0B] pl-10 pr-4 font-mono text-sm text-white placeholder:text-neutral-600 focus:border-[#FF5416] focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FF5416] text-sm font-semibold text-white transition-colors hover:bg-[#FF672F] disabled:opacity-60"
      >
        <ShieldCheck className="h-4 w-4" />
        <span>
          {loading
            ? "Verifying..."
            : totpEnabled
            ? "Verify & Enter Admin"
            : "Activate 2FA & Generate Recovery Codes"}
        </span>
      </button>
    </form>
  );
}
