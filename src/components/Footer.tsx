import Link from "next/link";

export function Footer() {
  return (
    <footer className="mx-auto mt-24 max-w-6xl border-t border-white/[0.08] px-6 py-10 text-sm text-neutral-400">
      <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
        <div>
          <span className="text-base font-semibold tracking-tight text-white">
            CitrusLabs<span className="text-[#FF5416]">.</span>
          </span>
          <p className="mt-1 text-xs text-neutral-500">
            AI-generated oil-painting wallpapers for personal desktop, ultrawide,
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
          <Link href="/licence" className="hover:text-white">
            Licence
          </Link>
          <Link href="/contact" className="hover:text-white">
            Contact
          </Link>
        </div>
      </div>
    </footer>
  );
}
