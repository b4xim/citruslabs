import { NextRequest, NextResponse } from "next/server";
import {
  ProviderDisabledError,
  receiveAndProcessWebhook,
  WebhookSignatureError,
} from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const rawBody = await req.text();

  try {
    const result = await receiveAndProcessWebhook({
      providerName: "youpi",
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
      console.warn("[webhook:youpi] Rejected invalid signature:", err.message);
      return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
    }
    if (err instanceof ProviderDisabledError) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    console.error("[webhook:youpi] Unexpected webhook error:", err);
    return NextResponse.json(
      { error: "Webhook processing error" },
      { status: 500 }
    );
  }
}
