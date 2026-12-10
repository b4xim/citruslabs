import type { Metadata } from "next";
import { headers } from "next/headers";
import { MembershipTier } from "@prisma/client";
import { CheckoutClient } from "@/components/CheckoutClient";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { getCurrentUser } from "@/lib/auth/session";
import { detectRegionPaymentHint, getActiveTierPricesTable } from "@/lib/payments";
import { buildPageMetadata } from "@/lib/seo";
import { getOfferSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Membership Checkout — Starter & Pro Vault",
  description:
    "Unlock Starter or Pro Vault one-time membership to download full-resolution impasto oil-painting wallpapers for 4K desktop, ultrawide, iPad, and phone.",
  path: "/checkout",
});

interface CheckoutPageProps {
  searchParams: Promise<{
    tier?: string;
    method?: string;
  }>;
}

export default async function CheckoutPage({ searchParams }: CheckoutPageProps) {
  const sp = await searchParams;
  const reqHeaders = await headers();
  const hint = detectRegionPaymentHint(reqHeaders);
  const [prices, user, offer] = await Promise.all([
    getActiveTierPricesTable(),
    getCurrentUser(),
    getOfferSettings(),
  ]);

  const initialTier =
    sp.tier?.toUpperCase() === "STARTER"
      ? MembershipTier.STARTER
      : MembershipTier.PRO;

  const initialMethod: "dodo" | "razorpay" = hint.suggestedMethod;

  return (
    <main className="min-h-screen bg-[#0B0B0B] text-white">
      <Navbar />

      <section className="mx-auto max-w-6xl px-6 pb-16 pt-6 lg:max-w-[1800px] lg:px-12 xl:px-16">
        <div className="mb-8">
          <p className="text-xs font-medium text-[#FF5A1F]">Checkout</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-[-0.03em] text-white sm:text-5xl">
            Unlock CitrusLabs Membership
          </h1>
          <p className="mt-2 text-sm text-neutral-400">
            {initialMethod === "razorpay"
              ? "Single one-time payment in Indian Rupees (INR) via UPI, Cards, NetBanking, or Wallets."
              : "Single one-time payment in USD via international card or digital wallet."}
          </p>
        </div>

        <CheckoutClient
          prices={prices}
          initialTier={initialTier}
          initialMethod={initialMethod}
          initialEmail={user?.email ?? ""}
          regionHintSource={hint.source}
          offer={offer}
        />
      </section>

      <Footer />
    </main>
  );
}
