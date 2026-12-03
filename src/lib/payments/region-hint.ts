import { PaymentProviderName, SupportedCurrency } from "./types";

const INDIAN_LANGUAGE_PREFIXES = [
  "en-in",
  "hi",
  "bn",
  "te",
  "mr",
  "ta",
  "gu",
  "kn",
  "ml",
  "pa",
  "or",
  "as",
];

export interface RegionPaymentHint {
  suggestedMethod: "dodo" | "youpi";
  suggestedCurrency: SupportedCurrency;
  source: "country_header" | "accept_language" | "default";
}

export function detectRegionPaymentHint(
  headers: Pick<Headers, "get">
): RegionPaymentHint {
  const country = (
    headers.get("cf-ipcountry") ??
    headers.get("x-vercel-ip-country") ??
    headers.get("x-country-code") ??
    ""
  )
    .trim()
    .toUpperCase();

  if (country === "IN") {
    return {
      suggestedMethod: "youpi",
      suggestedCurrency: "INR",
      source: "country_header",
    };
  }

  if (country && country !== "XX" && country !== "T1") {
    return {
      suggestedMethod: "dodo",
      suggestedCurrency: "USD",
      source: "country_header",
    };
  }

  const acceptLanguage = (headers.get("accept-language") ?? "").toLowerCase();
  if (acceptLanguage) {
    const tokens = acceptLanguage
      .split(",")
      .map((part) => part.split(";")[0].trim());
    const looksIndian = tokens.some((lang) =>
      INDIAN_LANGUAGE_PREFIXES.some(
        (prefix) => lang === prefix || lang.startsWith(`${prefix}-`)
      )
    );
    if (looksIndian) {
      return {
        suggestedMethod: "youpi",
        suggestedCurrency: "INR",
        source: "accept_language",
      };
    }
  }

  return {
    suggestedMethod: "dodo",
    suggestedCurrency: "USD",
    source: "default",
  };
}

export function currencyForMethod(
  method: PaymentProviderName
): SupportedCurrency {
  return method === "youpi" || method === "razorpay" ? "INR" : "USD";
}
