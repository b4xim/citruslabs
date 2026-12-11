import { MembershipTier } from "@prisma/client";

export function formatCurrencyAmount(amountMinor: number, currency: string): string {
  const major = amountMinor / 100;
  if (currency.toUpperCase() === "INR") {
    return `₹${major.toLocaleString("en-IN", {
      minimumFractionDigits: amountMinor % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `$${major.toLocaleString("en-US", {
    minimumFractionDigits: amountMinor % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function renderTransactionalEmailShell(params: {
  heading: string;
  intro: string;
  rows: Array<{ label: string; value: string; highlight?: boolean }>;
  ctaLabel: string;
  ctaUrl: string;
  footerNote: string;
}): string {
  const rowsHtml = params.rows
    .map(
      (r) =>
        `<tr><td style="padding:4px 0;color:#737373;">${r.label}</td><td align="right" style="padding:4px 0;${
          r.highlight ? "color:#FFFFFF;font-weight:600;" : ""
        }">${r.value}</td></tr>`
    )
    .join("");

  return `
<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background-color:#0B0B0B;color:#FAFAFA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <table width="100%" cellpadding="0" cellspacing="0" style="padding:36px 16px;">
      <tr>
        <td align="center">
          <table width="560" cellpadding="0" cellspacing="0" style="background-color:#151515;border:1px solid rgba(255,255,255,0.1);border-radius:20px;padding:32px;">
            <tr>
              <td>
                <p style="margin:0;font-size:18px;font-weight:700;color:#FFFFFF;">citruslabs<span style="color:#FF5416;">.</span></p>
                <h1 style="margin:18px 0 8px;font-size:24px;line-height:1.2;color:#FFFFFF;">${params.heading}</h1>
                <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#A3A3A3;">
                  ${params.intro}
                </p>
                <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0B0B0B;border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:16px;font-size:13px;color:#D4D4D4;">
                  ${rowsHtml}
                </table>
                <div style="margin-top:24px;">
                  <a href="${params.ctaUrl}" style="display:inline-block;background-color:#FF5416;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:999px;">
                    ${params.ctaLabel}
                  </a>
                </div>
                <p style="margin:24px 0 0;font-size:11px;line-height:1.5;color:#737373;">
                  ${params.footerNote}
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();
}

export function buildOrderConfirmationEmail(params: {
  orderId: string;
  tier: MembershipTier;
  amount: number;
  currency: string;
  provider: string;
  appUrl: string;
}): { subject: string; html: string; text: string } {
  const tierName = params.tier === MembershipTier.PRO ? "Pro Vault" : "Starter";
  const formattedAmount = formatCurrencyAmount(params.amount, params.currency);
  const galleryUrl = `${params.appUrl.replace(/\/+$/, "")}/gallery`;

  const subject = `Your citruslabs ${tierName} membership is confirmed`;

  const text = [
    `Thank you for joining citruslabs (${tierName}).`,
    ``,
    `Order ID: ${params.orderId}`,
    `Amount Paid: ${formattedAmount} (${params.currency})`,
    `Payment Method: ${params.provider.toUpperCase()}`,
    ``,
    `Browse the collection: ${galleryUrl}`,
    ``,
    `citruslabs — curated oil-painting wallpapers for personal use.`,
  ].join("\n");

  const html = renderTransactionalEmailShell({
    heading: `Payment Confirmed — Welcome to ${tierName}`,
    intro:
      "Your one-time citruslabs membership has been verified and activated.",
    rows: [
      { label: "Order ID", value: params.orderId },
      { label: "Tier", value: tierName },
      {
        label: "Amount Paid",
        value: `${formattedAmount} ${params.currency}`,
        highlight: true,
      },
    ],
    ctaLabel: "Open citruslabs →",
    ctaUrl: galleryUrl,
    footerNote:
      "All wallpapers are curated digital artwork in an impasto oil-painting style, licensed for personal device use only.",
  });

  return { subject, html, text };
}

export function buildPaymentFailedEmail(params: {
  orderId: string;
  tier: MembershipTier;
  amount: number;
  currency: string;
  provider: string;
  reason?: string;
  appUrl: string;
}): { subject: string; html: string; text: string } {
  const tierName = params.tier === MembershipTier.PRO ? "Pro Vault" : "Starter";
  const formattedAmount = formatCurrencyAmount(params.amount, params.currency);
  const checkoutUrl = `${params.appUrl.replace(/\/+$/, "")}/checkout?tier=${params.tier}`;
  const failureReason =
    params.reason?.trim() || "Payment authorization was not completed.";

  const subject = `Payment failed for your citruslabs ${tierName} order`;

  const text = [
    `Your citruslabs ${tierName} payment could not be completed.`,
    ``,
    `Order ID: ${params.orderId}`,
    `Amount: ${formattedAmount} (${params.currency})`,
    `Payment Method: ${params.provider.toUpperCase()}`,
    `Reason: ${failureReason}`,
    ``,
    `No membership charge was captured. You can retry checkout anytime: ${checkoutUrl}`,
  ].join("\n");

  const html = renderTransactionalEmailShell({
    heading: `Payment Not Completed — ${tierName}`,
    intro:
      "We could not verify payment for this order, so no membership charge was captured.",
    rows: [
      { label: "Order ID", value: params.orderId },
      { label: "Tier", value: tierName },
      { label: "Amount", value: `${formattedAmount} ${params.currency}` },
      { label: "Reason", value: failureReason, highlight: true },
    ],
    ctaLabel: "Retry Checkout →",
    ctaUrl: checkoutUrl,
    footerNote:
      "Need help with a pending bank debit or UPI attempt? Reply or email support with your Order ID.",
  });

  return { subject, html, text };
}
