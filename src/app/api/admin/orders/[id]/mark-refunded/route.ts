import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { adminMarkOrderRefundedAction } from "@/lib/admin/actions";
import { requireVerifiedAdminApi } from "@/lib/admin/auth";
import { getClientIp } from "@/lib/rate-limit";

const RefundSchema = z.object({
  reason: z.string().trim().max(200).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireVerifiedAdminApi(req);
  if (!admin) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  const parsed = RefundSchema.safeParse(body);

  try {
    const res = await adminMarkOrderRefundedAction({
      adminEmail: admin.email,
      orderId: id,
      reason: parsed.success ? parsed.data.reason : undefined,
      ip: getClientIp(req),
    });
    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to mark refunded" },
      { status: 400 }
    );
  }
}
