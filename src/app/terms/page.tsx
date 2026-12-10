import type { Metadata } from "next";
import { LegalPageShell } from "@/components/LegalPageShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Terms of Service",
  description:
    "CitrusLabs Terms of Service covering membership tiers, payment processing via Razorpay and Dodo Payments, and digital artwork access.",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <LegalPageShell
      eyebrow="Legal"
      title="Terms of Service"
      lastUpdated="December 2026"
    >
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">1. Overview</h2>
        <p>
          Welcome to CitrusLabs. By accessing our gallery or purchasing a Starter
          or Pro Vault membership, you agree to these Terms of Service and our{" "}
          <a href="/licence" className="text-[#FF7038] underline">
            Personal-Use Licence
          </a>
          . All wallpapers offered on CitrusLabs are digital artworks
          created in an impasto oil-painting style.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          2. Payment Processing &amp; Merchant of Record
        </h2>
        <p>
          International purchases in USD (Cards, Apple Pay, Google Pay, PayPal)
          are processed by <strong>Dodo Payments</strong> acting as our Merchant
          of Record. Your bank or card statement may show Dodo Payments as the
          billing descriptor, and Dodo Payments handles applicable global sales
          tax/VAT collection.
        </p>
        <p>
          Indian purchases in INR (UPI, Credit &amp; Debit Cards, NetBanking, and
          supported Wallets) are processed securely via{" "}
          <strong>Razorpay</strong>. Membership access is activated immediately
          upon server-side webhook verification of payment capture.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          3. Immediate Digital Delivery &amp; EU Withdrawal Waiver
        </h2>
        <p>
          CitrusLabs sells intangible digital downloads. By checking the immediate
          delivery acknowledgement at checkout, you consent to immediate access
          upon payment confirmation and acknowledge that statutory withdrawal
          rights (including the 14-day EU cooling-off period) cease once digital
          delivery begins.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          4. Acceptable Use &amp; Rate Limits
        </h2>
        <p>
          Accounts are for individual use only. Automated scraping, credential
          sharing, or bulk redistribution of full-resolution files is prohibited
          and subject to rate limits and account termination.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          5. Governing Law &amp; Disputes
        </h2>
        <p>
          These Terms are governed by the applicable laws of India (without
          prejudice to mandatory consumer protections in your jurisdiction). For
          billing or licence questions before initiating a bank dispute, please
          reach out via our{" "}
          <a href="/contact" className="text-[#FF7038] underline">
            Contact page
          </a>
          .
        </p>
      </section>
    </LegalPageShell>
  );
}
