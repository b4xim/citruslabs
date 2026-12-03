import { LegalPageShell } from "@/components/LegalPageShell";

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
          3. How Refunds Are Processed
        </h2>
        <p>
          For international orders paid in USD, refunds are processed through{" "}
          <strong>Dodo Payments</strong> (our Merchant of Record; your card
          statement may show Dodo Payments). For Indian UPI orders in INR,
          refunds are verified against bank settlement records and returned to
          the originating UPI account/VPA. Upon refund or chargeback dispute,
          your associated membership entitlement may be revoked.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          4. EU Statutory Withdrawal Notice
        </h2>
        <p>
          Before completing checkout, customers confirm immediate digital
          delivery and acknowledge waiving the 14-day EU right of withdrawal
          once access begins.{" "}
          <span className="text-neutral-500">
            (Editable template copy — review with legal counsel.)
          </span>
        </p>
      </section>
    </LegalPageShell>
  );
}
