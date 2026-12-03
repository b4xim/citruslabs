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

  const subject = `Your CitrusLabs ${tierName} membership is confirmed`;

  const text = [
    `Thank you for joining CitrusLabs (${tierName}).`,
    ``,
    `Order ID: ${params.orderId}`,
    `Amount Paid: ${formattedAmount} (${params.currency})`,
    `Payment Method: ${params.provider.toUpperCase()}`,
    ``,
    `Browse the collection: ${galleryUrl}`,
    ``,
    `CitrusLabs — curated oil-painting wallpapers for personal use.`,
  ].join("\n");

  const html = `
<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background-color:#0B0B0B;color:#FAFAFA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <table width="100%" cellpadding="0" cellspacing="0" style="padding:36px 16px;">
      <tr>
        <td align="center">
          <table width="560" cellpadding="0" cellspacing="0" style="background-color:#151515;border:1px solid rgba(255,255,255,0.1);border-radius:20px;padding:32px;">
            <tr>
              <td>
                <p style="margin:0;font-size:18px;font-weight:700;color:#FFFFFF;">CitrusLabs<span style="color:#FF5416;">.</span></p>
                <h1 style="margin:18px 0 8px;font-size:24px;line-height:1.2;color:#FFFFFF;">Payment Confirmed — Welcome to ${tierName}</h1>
                <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#A3A3A3;">
                  Your one-time CitrusLabs membership has been verified and activated.
                </p>
                <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0B0B0B;border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:16px;font-size:13px;color:#D4D4D4;">
                  <tr><td style="padding:4px 0;color:#737373;">Order ID</td><td align="right" style="padding:4px 0;">${params.orderId}</td></tr>
                  <tr><td style="padding:4px 0;color:#737373;">Tier</td><td align="right" style="padding:4px 0;">${tierName}</td></tr>
                  <tr><td style="padding:4px 0;color:#737373;">Amount Paid</td><td align="right" style="padding:4px 0;color:#FFFFFF;font-weight:600;">${formattedAmount} ${params.currency}</td></tr>
                </table>
                <div style="margin-top:24px;">
                  <a href="${galleryUrl}" style="display:inline-block;background-color:#FF5416;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:999px;">
                    Open CitrusLabs →
                  </a>
                </div>
                <p style="margin:24px 0 0;font-size:11px;line-height:1.5;color:#737373;">
                  All wallpapers are curated digital artwork in an impasto oil-painting style, licensed for personal device use only.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();

  return { subject, html, text };
}
