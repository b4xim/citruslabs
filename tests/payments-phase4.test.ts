import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as checkoutPost } from "@/app/api/checkout/route";
import { sendEmail } from "@/lib/email";
import { buildOrderConfirmationEmail, formatCurrencyAmount } from "@/lib/email/templates";
import { detectRegionPaymentHint } from "@/lib/payments/region-hint";

describe("Region hint non-blocking payment method detection", () => {
  it("suggests Razorpay INR for Indian country header or Indian Accept-Language", () => {
    expect(
      detectRegionPaymentHint(new Headers({ "cf-ipcountry": "IN" }))
    ).toEqual({
      suggestedMethod: "razorpay",
      suggestedCurrency: "INR",
      source: "country_header",
    });

    expect(
      detectRegionPaymentHint(new Headers({ "accept-language": "en-IN,en;q=0.9" }))
    ).toEqual({
      suggestedMethod: "razorpay",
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

  it("rejects mismatched gateway/currency in POST /api/checkout based on region", async () => {
    const usTryingRazorpay = new NextRequest("https://citruslabs.example/api/checkout", {
      method: "POST",
      headers: {
        "cf-ipcountry": "US",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        tier: "PRO",
        provider: "razorpay",
        currency: "INR",
        email: "buyer@example.com",
        digitalWaiverAccepted: true,
      }),
    });
    const resUs = await checkoutPost(usTryingRazorpay);
    expect(resUs.status).toBe(400);
    expect((await resUs.json()).error).toMatch(/Dodo Payments/i);

    const inTryingDodo = new NextRequest("https://citruslabs.example/api/checkout", {
      method: "POST",
      headers: {
        "cf-ipcountry": "IN",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        tier: "PRO",
        provider: "dodo",
        currency: "USD",
        email: "buyer@example.com",
        digitalWaiverAccepted: true,
      }),
    });
    const resIn = await checkoutPost(inTryingDodo);
    expect(resIn.status).toBe(400);
    expect((await resIn.json()).error).toMatch(/Razorpay/i);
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
