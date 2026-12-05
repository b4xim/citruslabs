import { LegalPageShell } from "@/components/LegalPageShell";

export default function ShippingPolicyPage() {
  return (
    <LegalPageShell
      eyebrow="Legal"
      title="Shipping & Digital Delivery Policy"
      lastUpdated="December 2026"
    >
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          1. 100% Digital Delivery — No Physical Shipping
        </h2>
        <p>
          CitrusLabs sells digital high-resolution wallpaper collections only. No
          physical prints, drives, or packages are shipped, and shipping fees
          are always ₹0 / $0.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          2. Delivery Timeline
        </h2>
        <p>
          Your Starter or Pro Vault membership unlocks <strong>instantly</strong>{" "}
          (typically within seconds) once Razorpay (for INR orders) or Dodo
          Payments (for USD orders) sends a verified server-side payment
          confirmation webhook. An order confirmation email is sent immediately
          to your checkout email address.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          3. How to Access Your Downloads
        </h2>
        <p>
          Sign in or register at{" "}
          <a href="/login" className="text-[#FF7038] underline">
            /login
          </a>{" "}
          using the exact email address entered at checkout (via email/password
          or Google Sign-In), then open your{" "}
          <a href="/vault" className="text-[#FF7038] underline">
            Member Vault
          </a>{" "}
          to download all 5 calibrated device sizes directly via 5-minute signed
          links.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          4. Delayed Confirmation Support
        </h2>
        <p>
          If funds were debited and your Vault access does not unlock within 15
          minutes, contact us via the{" "}
          <a href="/contact" className="text-[#FF7038] underline">
            Contact page
          </a>{" "}
          with your Order ID or Razorpay Payment ID and we will resolve it
          promptly.
        </p>
      </section>
    </LegalPageShell>
  );
}
