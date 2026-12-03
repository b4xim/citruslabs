import { DodoProvider } from "./dodo";
import { RazorpayProvider } from "./razorpay";
import { YoupiProvider } from "./youpi";
import {
  PaymentProvider,
  PaymentProviderName,
} from "./types";

const providerRegistry = new Map<PaymentProviderName, PaymentProvider>();

export function registerPaymentProvider(provider: PaymentProvider): void {
  providerRegistry.set(provider.name, provider);
}

export function getPaymentProvider(name: PaymentProviderName): PaymentProvider {
  ensureDefaultProvidersRegistered();
  const provider = providerRegistry.get(name);
  if (!provider) {
    throw new Error(`Unknown payment provider: ${name}`);
  }
  return provider;
}

export function listPaymentProviders(): PaymentProvider[] {
  ensureDefaultProvidersRegistered();
  return Array.from(providerRegistry.values());
}

export function resetPaymentProviderRegistry(): void {
  providerRegistry.clear();
}

function ensureDefaultProvidersRegistered(): void {
  if (providerRegistry.size > 0) return;

  registerPaymentProvider(new DodoProvider());
  registerPaymentProvider(new YoupiProvider());
  registerPaymentProvider(new RazorpayProvider());
}
