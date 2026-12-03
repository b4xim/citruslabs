import { LegalPageShell } from "@/components/LegalPageShell";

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
          membership: your email address (for passwordless login, receipts, and
          optional sample-pack or wallpaper emails), order identifiers from our
          payment processors, and security/rate-limit logs for downloads.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          2. Payment Card &amp; UPI Details
        </h2>
        <p>
          CitrusLabs never receives or stores raw card numbers, CVVs, or UPI PINs.
          International payments are handled by Dodo Payments (Merchant of
          Record), and Indian UPI payments are handled by our UPI gateway.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          3. Cookies &amp; Sessions
        </h2>
        <p>
          We use strictly necessary HTTP-only cookies for member authentication
          and checkout continuity. We do not embed third-party ad trackers.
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
