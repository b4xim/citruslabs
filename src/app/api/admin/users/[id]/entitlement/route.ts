import { MembershipTier } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { adminManualEntitlementAction } from "@/lib/admin/actions";
import { requireVerifiedAdminApi } from "@/lib/admin/auth";
import { getClientIp } from "@/lib/rate-limit";

const EntitlementActionSchema = z.object({
  action: z.enum(["grant", "revoke"]),
  tier: z.nativeEnum(MembershipTier),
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
  const body = await req.json();
  const parsed = EntitlementActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  try {
    const res = await adminManualEntitlementAction({
      adminEmail: admin.email,
      userId: id,
      action: parsed.data.action,
      tier: parsed.data.tier,
      reason: parsed.data.reason,
      ip: getClientIp(req),
    });
    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Action failed" },
      { status: 400 }
    );
  }
}
