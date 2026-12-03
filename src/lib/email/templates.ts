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
    `CitrusLabs — AI-generated oil-painting wallpapers for personal use.`,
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
                  All wallpapers are AI-generated artwork in an impasto oil-painting style, licensed for personal device use only.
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

export function buildMagicLinkEmail(params: {
  magicLinkUrl: string;
}): { subject: string; html: string; text: string } {
  const subject = "Sign in to CitrusLabs";
  const text = [
    "Sign in to your CitrusLabs account using this single-use link (expires in 15 minutes):",
    "",
    params.magicLinkUrl,
    "",
    "If you did not request this email, you can safely ignore it.",
  ].join("\n");

  const html = `
<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background-color:#0B0B0B;color:#FAFAFA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <table width="100%" cellpadding="0" cellspacing="0" style="padding:36px 16px;">
      <tr>
        <td align="center">
          <table width="520" cellpadding="0" cellspacing="0" style="background-color:#151515;border:1px solid rgba(255,255,255,0.1);border-radius:20px;padding:32px;">
            <tr>
              <td>
                <p style="margin:0;font-size:18px;font-weight:700;color:#FFFFFF;">CitrusLabs<span style="color:#FF5416;">.</span></p>
                <h1 style="margin:18px 0 8px;font-size:22px;color:#FFFFFF;">Your sign-in link</h1>
                <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#A3A3A3;">
                  Click below to access your CitrusLabs Vault and downloads. This link expires in 15 minutes and can only be used once.
                </p>
                <a href="${params.magicLinkUrl}" style="display:inline-block;background-color:#FF5416;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:999px;">
                  Sign In to CitrusLabs →
                </a>
                <p style="margin:24px 0 0;font-size:11px;color:#737373;">
                  If you didn&apos;t request this sign-in link, ignore this message.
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

export function buildWallpaperDeliveryEmail(params: {
  wallpaperTitle: string;
  deviceLabel: string;
  dimensions: string;
  signedUrl: string;
  expiresMinutes: number;
  attached: boolean;
}): { subject: string; html: string; text: string } {
  const subject = `Your CitrusLabs wallpaper: ${params.wallpaperTitle} (${params.deviceLabel})`;
  const attachmentNote = params.attached
    ? "The full-resolution file is attached to this email, and you can also use the expiring download link below."
    : "Because this master file exceeds 10 MB, use the expiring direct download link below to save it.";

  const text = [
    `CitrusLabs Wallpaper Delivery: ${params.wallpaperTitle}`,
    `Variant: ${params.deviceLabel} (${params.dimensions})`,
    "",
    attachmentNote,
    "",
    `Download link (expires in ${params.expiresMinutes} minutes):`,
    params.signedUrl,
    "",
    "Licensed for personal use only. Do not resell or redistribute.",
  ].join("\n");

  const html = `
<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background-color:#0B0B0B;color:#FAFAFA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <table width="100%" cellpadding="0" cellspacing="0" style="padding:36px 16px;">
      <tr>
        <td align="center">
          <table width="540" cellpadding="0" cellspacing="0" style="background-color:#151515;border:1px solid rgba(255,255,255,0.1);border-radius:20px;padding:32px;">
            <tr>
              <td>
                <p style="margin:0;font-size:18px;font-weight:700;color:#FFFFFF;">CitrusLabs<span style="color:#FF5416;">.</span></p>
                <h1 style="margin:18px 0 8px;font-size:22px;color:#FFFFFF;">${params.wallpaperTitle}</h1>
                <p style="margin:0 0 14px;font-size:13px;color:#FF7038;font-weight:600;">
                  ${params.deviceLabel} · ${params.dimensions}
                </p>
                <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#A3A3A3;">
                  ${attachmentNote}
                </p>
                <a href="${params.signedUrl}" style="display:inline-block;background-color:#FF5416;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:999px;">
                  Download Full-Resolution File →
                </a>
                <p style="margin:20px 0 0;font-size:12px;color:#737373;">
                  Link expires in ${params.expiresMinutes} minutes. Licensed for personal display use only.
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
