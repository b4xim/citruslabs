import type { Metadata } from "next";
import { LegalPageShell } from "@/components/LegalPageShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Contact & Billing Support",
  description:
    "Reach CitrusLabs support for help with Razorpay or Dodo Payments orders, download access, or licensing questions.",
  path: "/contact",
});

export default function ContactPage() {
  const supportEmail = process.env.SUPPORT_EMAIL ?? "support@citruslabs.co";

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
          Need help with a pending Razorpay payment, a Dodo Payments receipt, or
          accessing your downloads? Email us at{" "}
          <a
            href={`mailto:${supportEmail}`}
            className="font-medium text-[#FF7038] underline"
          >
            {supportEmail}
          </a>{" "}
          and include your <strong>Order ID</strong> (or Razorpay Payment ID)
          and checkout email address.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">Response Time</h2>
        <p>
          We respond to billing, refund, and technical support inquiries within
          1–2 business days (Monday to Friday, IST).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          Statement Descriptor &amp; Merchant Details
        </h2>
        <p>
          Indian INR transactions are processed securely via{" "}
          <strong>Razorpay</strong>. International card, Apple Pay, Google Pay,
          and PayPal purchases are processed by <strong>Dodo Payments</strong>{" "}
          (Merchant of Record) and may appear under Dodo Payments on your
          statement. CitrusLabs operates digitally from India.
        </p>
      </section>
    </LegalPageShell>
  );
}
