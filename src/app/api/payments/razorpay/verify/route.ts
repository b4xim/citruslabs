import { PaymentProvider as PrismaPaymentProvider } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  getPaymentProvider,
  processVerifiedWebhookEvent,
  verifyRazorpayCheckoutSignature,
  WebhookSignatureError,
} from "@/lib/payments";
import { maintenanceJsonResponseIfActive } from "@/lib/settings";

const VerifySchema = z.object({
  orderId: z.string().trim().min(1, "Order ID is required."),
  razorpay_payment_id: z.string().trim().min(1, "Payment ID is required."),
  razorpay_order_id: z.string().trim().min(1, "Razorpay Order ID is required."),
  razorpay_signature: z.string().trim().min(1, "Payment signature is required."),
});

export async function POST(req: NextRequest) {
  const maint = await maintenanceJsonResponseIfActive();
  if (maint) return maint;

  const provider = getPaymentProvider("razorpay");
  if (!provider.isEnabled()) {
    return NextResponse.json(
      { error: "Razorpay checkout is not enabled." },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = VerifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Missing required payment verification fields." },
      { status: 400 }
    );
  }

  const {
    orderId,
    razorpay_payment_id,
    razorpay_order_id,
    razorpay_signature,
  } = parsed.data;

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      provider: true,
      providerOrderId: true,
      amount: true,
      currency: true,
      customerEmail: true,
    },
  });

  if (!order || order.provider !== PrismaPaymentProvider.RAZORPAY) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  if (order.providerOrderId !== razorpay_order_id) {
    return NextResponse.json(
      { error: "Razorpay order ID does not match order record." },
      { status: 400 }
    );
  }

  try {
    verifyRazorpayCheckoutSignature({
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
      keySecret: process.env.RAZORPAY_KEY_SECRET ?? "",
    });
  } catch (err) {
    if (err instanceof WebhookSignatureError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  const result = await processVerifiedWebhookEvent({
    event: {
      type: "paid",
      eventId: `checkout_verify:${razorpay_payment_id}`,
      eventType: "checkout.verified",
      provider: "razorpay",
      providerOrderId: razorpay_order_id,
      providerPaymentId: razorpay_payment_id,
      internalOrderId: order.id,
      amount: order.amount,
      currency: order.currency,
      email: order.customerEmail,
      raw: {
        source: "checkout_signature_verify",
        razorpay_order_id,
        razorpay_payment_id,
      },
    },
  });

  return NextResponse.json({
    ok: true,
    orderId: order.id,
    status: result.status,
  });
}
