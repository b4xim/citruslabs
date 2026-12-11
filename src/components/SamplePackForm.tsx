"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { GoogleMark } from "@/components/LoginForm";
import { PillButton } from "@/components/PillButton";
import { getStoredFirstTouchAttribution } from "@/lib/analytics/client";

export function SamplePackForm({
  isSignedIn = false,
}: {
  isSignedIn?: boolean;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  if (isSignedIn) {
    return (
      <div className="mt-6">
        <PillButton href="/gallery?tier=FREE" variant="orange">
          Download 6 Free Samples
        </PillButton>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const { anonSessionId, attribution } = getStoredFirstTouchAttribution();
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          marketingOptIn,
          next: "/gallery?tier=FREE",
          anonSessionId,
          attribution,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not create account.");
        setLoading(false);
        return;
      }
      window.location.href = data.redirectTo ?? "/gallery?tier=FREE";
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="mt-6 space-y-3">
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@domain.com"
            aria-label="Email address for free registration"
            className="h-12 rounded-full border border-white/15 bg-[#0B0B0B] px-5 text-sm text-white placeholder:text-neutral-500 focus:border-[#FF5416] focus:outline-none"
          />
          <input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (8+ chars)"
            aria-label="Password for free registration"
            className="h-12 rounded-full border border-white/15 bg-[#0B0B0B] px-5 text-sm text-white placeholder:text-neutral-500 focus:border-[#FF5416] focus:outline-none"
          />
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 px-1 text-xs text-neutral-300">
          <input
            type="checkbox"
            checked={marketingOptIn}
            onChange={(e) => setMarketingOptIn(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-white/25 bg-[#0B0B0B] accent-[#FF5416]"
          />
          <span>
            Send me occasional new wallpaper drops and offer updates (unsubscribe anytime).
          </span>
        </label>

        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            type="submit"
            disabled={loading}
            className="group inline-flex h-12 flex-1 items-center justify-between gap-3 rounded-full bg-[#FF5416] pl-5 pr-2 text-sm font-medium text-white transition-colors hover:bg-[#FF672F] disabled:opacity-60"
          >
            <span>
              {loading ? "Creating Account..." : "Register Free & Download"}
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#FF5416] transition-transform group-hover:translate-x-0.5">
              <ArrowRight className="h-4 w-4" />
            </span>
          </button>

          <a
            href={
              marketingOptIn
                ? "/api/auth/google?next=%2Fgallery%3Ftier%3DFREE&marketing=1"
                : "/api/auth/google?next=%2Fgallery%3Ftier%3DFREE"
            }
            className="inline-flex h-12 items-center justify-center gap-2.5 rounded-full border border-white/15 bg-[#0B0B0B] px-5 text-sm font-medium text-white transition-colors hover:border-white/30 hover:bg-[#1B1B1B]"
          >
            <GoogleMark />
            <span>Google</span>
          </a>
        </div>
      </form>

      <p className="text-xs text-neutral-500">
        Already registered?{" "}
        <Link
          href="/login?next=/gallery?tier=FREE"
          className="text-neutral-300 underline underline-offset-4 hover:text-white"
        >
          Sign in
        </Link>
      </p>

      {error && <p className="text-sm text-red-400">{error}</p>}
    </div>
  );
}
