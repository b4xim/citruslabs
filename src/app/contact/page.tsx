import { LegalPageShell } from "@/components/LegalPageShell";

export default function ContactPage() {
  const supportEmail = process.env.SUPPORT_EMAIL ?? "support@citruslabs.example";

  return (
    <LegalPageShell
      eyebrow="Support"
      title="Contact Us"
      lastUpdated="December 2026"
    >
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          Customer &amp; Billing Support
        </h2>
        <p>
          Need help with a pending UPI reconciliation, a Dodo Payments receipt,
          or accessing your downloads? Email us at{" "}
          <a
            href={`mailto:${supportEmail}`}
            className="font-medium text-[#FF7038] underline"
          >
            {supportEmail}
          </a>{" "}
          and include your <strong>Order ID</strong> and checkout email address.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">Response Time</h2>
        <p>
          We respond to billing and technical support inquiries within 1–2
          business days.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          Statement Descriptor Help
        </h2>
        <p>
          International card, Apple Pay, Google Pay, and PayPal purchases are
          processed by <strong>Dodo Payments</strong> (Merchant of Record) and
          may appear under Dodo Payments on your statement.
        </p>
      </section>
    </LegalPageShell>
  );
}
