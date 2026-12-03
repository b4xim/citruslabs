import Link from "next/link";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";

interface LegalPageShellProps {
  eyebrow: string;
  title: string;
  lastUpdated: string;
  children: React.ReactNode;
}

export function LegalPageShell({
  eyebrow,
  title,
  lastUpdated,
  children,
}: LegalPageShellProps) {
  return (
    <main className="min-h-screen bg-[#0B0B0B] text-white">
      <Navbar />

      <article className="mx-auto max-w-3xl px-6 pb-16 pt-6">
        <p className="text-xs font-medium text-[#FF5A1F]">{eyebrow}</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-[-0.03em] text-white sm:text-5xl">
          {title}
        </h1>
        <p className="mt-3 text-xs text-neutral-500">
          Last updated: {lastUpdated} · Template copy (review with legal counsel
          before commercial launch)
        </p>

        <div className="mt-8 space-y-6 rounded-[26px] border border-white/[0.08] bg-[#141414] p-7 text-sm leading-relaxed text-neutral-300 sm:p-9">
          {children}
        </div>

        <div className="mt-6 flex flex-wrap gap-4 text-xs text-neutral-400">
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
      </article>

      <Footer />
    </main>
  );
}
