import { NextRequest, NextResponse } from "next/server";
import { adminResendOrderEmailAction } from "@/lib/admin/actions";
import { requireVerifiedAdminApi } from "@/lib/admin/auth";
import { getClientIp } from "@/lib/rate-limit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireVerifiedAdminApi(req);
  if (!admin) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { id } = await context.params;
  try {
    const res = await adminResendOrderEmailAction({
      adminEmail: admin.email,
      orderId: id,
      ip: getClientIp(req),
    });
    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to resend email" },
      { status: 400 }
    );
  }
}
