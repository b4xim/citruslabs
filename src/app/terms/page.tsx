import { LegalPageShell } from "@/components/LegalPageShell";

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
          . All wallpapers offered on CitrusLabs are AI-generated digital artworks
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
          Indian purchases in INR via UPI are processed directly through our
          Indian UPI gateway (YouPI-PG). Membership access is activated only
          after server-side webhook verification of your payment.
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
          delivery begins.{" "}
          <span className="text-neutral-500">
            (Template clause — review with legal counsel.)
          </span>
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
    </LegalPageShell>
  );
}
