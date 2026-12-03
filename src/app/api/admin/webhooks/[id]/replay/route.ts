import { NextRequest, NextResponse } from "next/server";
import { writeAdminAuditLog } from "@/lib/admin/audit";
import { requireVerifiedAdminApi } from "@/lib/admin/auth";
import { replayFailedWebhookEvent } from "@/lib/payments";
import { getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireVerifiedAdminApi(req);
  if (!admin) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "Missing webhook ID" }, { status: 400 });
  }

  try {
    const result = await replayFailedWebhookEvent({ webhookEventId: id });
    await writeAdminAuditLog({
      adminEmail: admin.email,
      action: "webhook.reprocess",
      target: id,
      metadata: { resultStatus: result.status, orderId: result.orderId },
      ip: getClientIp(req),
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Replay failed" },
      { status: 400 }
    );
  }
}
