import Link from "next/link";
import { CookiePreferencesButton } from "./CookiePreferencesButton";

export function Footer() {
  return (
    <footer className="mx-auto mt-24 max-w-6xl border-t border-white/[0.08] px-6 py-10 text-sm text-neutral-400 lg:max-w-[1800px] lg:px-12 xl:px-16">
      <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
        <div>
          <Link href="/" aria-label="CitrusLabs home" className="inline-block">
            <img
              src="/brand/logo-wordmark.png"
              alt="CitrusLabs"
              className="h-6 w-auto"
            />
          </Link>
          <p className="mt-2 text-xs text-neutral-500">
            Curated oil-painting wallpapers for personal desktop, ultrawide,
            tablet, and mobile displays.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs text-neutral-400">
          <Link href="/gallery" className="hover:text-white">
            Gallery
          </Link>
          <Link href="/#pricing" className="hover:text-white">
            Pricing
          </Link>
          <Link href="/terms" className="hover:text-white">
            Terms
          </Link>
          <Link href="/privacy" className="hover:text-white">
            Privacy
          </Link>
          <Link href="/refund-policy" className="hover:text-white">
            Refund Policy
          </Link>
          <Link href="/shipping-policy" className="hover:text-white">
            Digital Delivery
          </Link>
          <Link href="/licence" className="hover:text-white">
            Licence
          </Link>
          <Link href="/contact" className="hover:text-white">
            Contact
          </Link>
          <CookiePreferencesButton />
        </div>
      </div>
    </footer>
  );
}
