import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { writeAdminAuditLog } from "@/lib/admin/audit";
import { requireVerifiedAdminApi } from "@/lib/admin/auth";
import { prisma } from "@/lib/db";
import { getClientIp } from "@/lib/rate-limit";

const PublishSchema = z.object({
  published: z.boolean(),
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
  const parsed = PublishSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const updated = await prisma.wallpaper.update({
    where: { id },
    data: { published: parsed.data.published },
    select: { id: true, slug: true, published: true },
  });

  await writeAdminAuditLog({
    adminEmail: admin.email,
    action: updated.published ? "wallpaper.publish" : "wallpaper.unpublish",
    target: updated.slug,
    metadata: { wallpaperId: updated.id, published: updated.published },
    ip: getClientIp(req),
  });

  return NextResponse.json(updated);
}
