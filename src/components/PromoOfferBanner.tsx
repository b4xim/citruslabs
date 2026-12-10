"use client";

import { useState } from "react";
import Link from "next/link";
import { Flame, X } from "lucide-react";

interface PromoOfferBannerProps {
  badge: string;
  text: string;
  dismissKey?: string;
}

export function PromoOfferBanner({ badge, text }: PromoOfferBannerProps) {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed || !text.trim()) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Promotional offer"
      className="relative z-40 border-b border-black/15 bg-gradient-to-r from-[#E54208] via-[#FF5416] to-[#FF6A2E] text-white"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2.5 px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:gap-3 sm:px-6 sm:py-2 lg:max-w-[1800px] lg:px-12 xl:px-16">
        <Link
          href="/#pricing"
          className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-[11px] leading-snug sm:flex-nowrap sm:text-xs"
        >
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
            <Flame className="h-3 w-3" />
            <span>{badge}</span>
          </span>
          <span className="font-medium text-white underline-offset-2 hover:underline">
            {text}
          </span>
          <span className="hidden shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#C83400] sm:inline-flex">
            View Offer →
          </span>
        </Link>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss promotional banner"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/20 text-white/90 transition-colors hover:bg-black/35 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
