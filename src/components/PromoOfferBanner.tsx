"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Flame, X } from "lucide-react";

const STORAGE_KEY = "citruslabs_dismissed_offer";

interface PromoOfferBannerProps {
  badge: string;
  text: string;
  dismissKey: string;
}

export function PromoOfferBanner({
  badge,
  text,
  dismissKey,
}: PromoOfferBannerProps) {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === dismissKey) {
        setDismissed(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [dismissKey]);

  function handleDismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(STORAGE_KEY, dismissKey);
    } catch {
      // ignore storage errors
    }
  }

  if (dismissed || !text.trim()) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Promotional offer"
      className="relative z-40 border-b border-black/15 bg-gradient-to-r from-[#E54208] via-[#FF5416] to-[#FF6A2E] text-white"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 text-xs sm:px-6 lg:max-w-[1800px] lg:px-12 xl:px-16">
        <div className="flex min-w-0 flex-1 items-center justify-center gap-2 sm:gap-2.5">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
            <Flame className="h-3 w-3" />
            <span>{badge}</span>
          </span>
          <Link
            href="/#pricing"
            className="truncate font-medium text-white underline-offset-2 hover:underline"
          >
            {text}
          </Link>
          <Link
            href="/#pricing"
            className="hidden shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#C83400] transition-opacity hover:opacity-90 sm:inline-flex"
          >
            View Offer →
          </Link>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss promotional banner"
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/20 text-white/90 transition-colors hover:bg-black/35 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
