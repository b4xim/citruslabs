import type { Metadata } from "next";
import { LegalPageShell } from "@/components/LegalPageShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Privacy Policy",
  description:
    "How CitrusLabs collects, processes, and protects account, authentication, and payment verification information.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <LegalPageShell
      eyebrow="Legal"
      title="Privacy Policy"
      lastUpdated="December 2026"
    >
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          1. Data We Collect
        </h2>
        <p>
          We collect only the information needed to deliver your digital
          membership: your email address (for account sign-in and purchase
          receipts), order identifiers from our payment processors, and
          security/rate-limit logs for downloads.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          2. Payment Card &amp; UPI Details (Razorpay &amp; Dodo Payments)
        </h2>
        <p>
          CitrusLabs never receives or stores raw card numbers, CVVs, banking
          credentials, or UPI PINs. Indian purchases in INR are processed
          through <strong>Razorpay</strong> on PCI-DSS compliant checkout flows,
          and international USD purchases are processed by{" "}
          <strong>Dodo Payments</strong> (Merchant of Record). We exchange only
          order references, payment verification IDs, currency, and your
          checkout email with our payment processors to fulfill your membership
          and prevent fraud.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          3. Authentication, Google Sign-In &amp; Cookies
        </h2>
        <p>
          We use strictly necessary HTTP-only cookies for member authentication
          and checkout continuity. If you choose to sign in with Google, we
          request only your verified email address and profile name to link or
          create your CitrusLabs account. Optional first-party attribution
          tracking is stored only with your explicit cookie consent, and we do not
          embed third-party advertising trackers.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          4. Data Deletion Requests
        </h2>
        <p>
          You may request account or email-signup deletion at any time via our{" "}
          <a href="/contact" className="text-[#FF7038] underline">
            Contact page
          </a>
          . Billing records required for tax/accounting compliance may be
          retained where legally mandated.
        </p>
      </section>
    </LegalPageShell>
  );
}
