import type { Metadata } from "next";
import { LegalPageShell } from "@/components/LegalPageShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Refund & Cancellation Policy",
  description:
    "Refund, duplicate charge, and digital membership cancellation policy for CitrusLabs purchases in USD and INR.",
  path: "/refund-policy",
});

export default function RefundPolicyPage() {
  return (
    <LegalPageShell
      eyebrow="Legal"
      title="Refund & Cancellation Policy"
      lastUpdated="December 2026"
    >
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          1. Digital Goods — All Sales Final After Delivery
        </h2>
        <p>
          CitrusLabs memberships (Starter and Pro Vault) grant immediate access to
          non-returnable digital artwork files. Because full-resolution files
          can be downloaded immediately once payment is verified, purchases are
          generally <strong>non-refundable</strong> and cannot be cancelled
          after access is granted.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          2. Exceptions (Duplicate Charges or Technical Failure)
        </h2>
        <p>
          If you were accidentally charged twice for the same tier, or if a
          verified technical issue prevented access to your paid membership and
          could not be resolved within 48 hours of contacting us, we will issue
          a full refund.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          3. How Refunds Are Processed &amp; Timelines
        </h2>
        <p>
          For Indian orders paid in INR via <strong>Razorpay</strong> (UPI,
          Cards, NetBanking, or Wallets), approved refunds are issued directly
          back to the originating payment method through Razorpay and typically
          reflect within <strong>5–7 business days</strong> depending on your
          bank. For international orders paid in USD, refunds are processed
          through <strong>Dodo Payments</strong> (our Merchant of Record; your
          statement may show Dodo Payments) within 5–10 business days. Upon
          refund or chargeback dispute, the associated membership entitlement is
          revoked.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          4. EU Statutory Withdrawal Notice
        </h2>
        <p>
          Before completing checkout, customers confirm immediate digital
          delivery and acknowledge waiving the 14-day EU right of withdrawal
          once access begins.
        </p>
      </section>
    </LegalPageShell>
  );
}
