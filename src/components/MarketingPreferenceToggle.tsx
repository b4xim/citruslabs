"use client";

import { useState } from "react";
import { Loader2, Mail } from "lucide-react";

interface MarketingPreferenceToggleProps {
  initialOptIn: boolean;
}

export function MarketingPreferenceToggle({
  initialOptIn,
}: MarketingPreferenceToggleProps) {
  const [optedIn, setOptedIn] = useState(initialOptIn);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");

  async function handleToggle(nextValue: boolean) {
    setSaving(true);
    setError("");
    setStatusMessage("");

    try {
      const res = await fetch("/api/account/marketing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marketingOptIn: nextValue }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not update email preferences.");
        return;
      }
      setOptedIn(Boolean(data.marketingOptIn));
      setStatusMessage(
        data.marketingOptIn
          ? "Subscribed to wallpaper drops and offer updates."
          : "Unsubscribed from promotional emails."
      );
    } catch {
      setError("Network error while saving preferences.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-[26px] border border-white/[0.08] bg-[#141414] p-6 sm:p-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-base font-semibold text-white">
            <Mail className="h-4 w-4 text-[#FF5416]" />
            <h2>Drop &amp; Offer Emails</h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-neutral-400">
            Receive occasional emails when new wallpaper packs drop or limited-time
            offers launch. Order receipts are always sent separately.
          </p>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => handleToggle(!optedIn)}
          className={`inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full border px-5 text-xs font-semibold transition-colors disabled:opacity-60 ${
            optedIn
              ? "border-[#FF5416]/50 bg-[#FF5416]/15 text-[#FFB396] hover:bg-[#FF5416]/25"
              : "border-white/15 bg-[#0B0B0B] text-neutral-300 hover:border-white/30 hover:text-white"
          }`}
        >
          {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {optedIn ? "Subscribed (Click to Unsubscribe)" : "Subscribe to Drops"}
        </button>
      </div>

      {statusMessage && (
        <p className="mt-3 text-xs text-emerald-400">{statusMessage}</p>
      )}
      {error && <p className="mt-3 text-xs text-red-400">{error}</p>}
    </div>
  );
}
