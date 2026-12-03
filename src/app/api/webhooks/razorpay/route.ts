import { NextRequest, NextResponse } from "next/server";
import {
  ProviderDisabledError,
  receiveAndProcessWebhook,
  WebhookSignatureError,
} from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (process.env.PAYMENT_RAZORPAY_ENABLED !== "true") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const rawBody = await req.text();

  try {
    const result = await receiveAndProcessWebhook({
      providerName: "razorpay",
      rawBody,
      headers: req.headers,
    });

    return NextResponse.json(
      {
        received: true,
        duplicate: result.duplicate,
        status: result.status,
      },
      { status: 200 }
    );
  } catch (err) {
    if (err instanceof WebhookSignatureError) {
      console.warn("[webhook:razorpay] Rejected invalid signature:", err.message);
      return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
    }
    if (err instanceof ProviderDisabledError) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    console.error("[webhook:razorpay] Unexpected webhook error:", err);
    return NextResponse.json(
      { error: "Webhook processing error" },
      { status: 500 }
    );
  }
}
