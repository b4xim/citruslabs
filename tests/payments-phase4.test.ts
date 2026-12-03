import { describe, expect, it } from "vitest";
import { sendEmail } from "@/lib/email";
import { buildOrderConfirmationEmail, formatCurrencyAmount } from "@/lib/email/templates";
import { detectRegionPaymentHint } from "@/lib/payments/region-hint";

describe("Region hint non-blocking payment method detection", () => {
  it("suggests YouPI INR for Indian country header or Indian Accept-Language", () => {
    expect(
      detectRegionPaymentHint(new Headers({ "cf-ipcountry": "IN" }))
    ).toEqual({
      suggestedMethod: "youpi",
      suggestedCurrency: "INR",
      source: "country_header",
    });

    expect(
      detectRegionPaymentHint(new Headers({ "accept-language": "en-IN,en;q=0.9" }))
    ).toEqual({
      suggestedMethod: "youpi",
      suggestedCurrency: "INR",
      source: "accept_language",
    });
  });

  it("suggests Dodo USD for non-IN countries and default headers", () => {
    expect(
      detectRegionPaymentHint(new Headers({ "x-vercel-ip-country": "US" }))
    ).toEqual({
      suggestedMethod: "dodo",
      suggestedCurrency: "USD",
      source: "country_header",
    });

    expect(detectRegionPaymentHint(new Headers())).toEqual({
      suggestedMethod: "dodo",
      suggestedCurrency: "USD",
      source: "default",
    });
  });
});

describe("Email formatting and port 25 restriction", () => {
  it("formats USD and INR amounts accurately and builds confirmation emails", () => {
    expect(formatCurrencyAmount(2400, "USD")).toBe("$24");
    expect(formatCurrencyAmount(149900, "INR")).toBe("₹1,499");

    const mail = buildOrderConfirmationEmail({
      orderId: "ord_123",
      tier: "PRO",
      amount: 2400,
      currency: "USD",
      provider: "dodo",
      appUrl: "https://citruslabs.example",
    });
    expect(mail.subject).toContain("CitrusLabs Pro Vault");
    expect(mail.html).toContain("$24 USD");
    expect(mail.text).toContain("ord_123");
  });

  it("explicitly forbids SMTP port 25", async () => {
    const prevPort = process.env.SMTP_PORT;
    const prevProvider = process.env.EMAIL_PROVIDER;
    process.env.EMAIL_PROVIDER = "smtp";
    process.env.SMTP_PORT = "25";

    await expect(
      sendEmail({
        to: "buyer@example.com",
        subject: "Test",
        html: "<p>Test</p>",
        text: "Test",
      })
    ).rejects.toThrow(/port 25 is forbidden/i);

    if (prevPort === undefined) delete process.env.SMTP_PORT;
    else process.env.SMTP_PORT = prevPort;
    if (prevProvider === undefined) delete process.env.EMAIL_PROVIDER;
    else process.env.EMAIL_PROVIDER = prevProvider;
  });
});
