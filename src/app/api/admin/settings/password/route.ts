import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { writeAdminAuditLog } from "@/lib/admin/audit";
import {
  hashAdminPassword,
  requireVerifiedAdminApi,
  verifyConfiguredAdminPassword,
} from "@/lib/admin/auth";
import { prisma } from "@/lib/db";
import { getClientIp } from "@/lib/rate-limit";

const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password."),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters.")
    .max(128, "New password is too long."),
});

export async function POST(req: NextRequest) {
  const admin = await requireVerifiedAdminApi(req);
  if (!admin) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = ChangePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid password input." },
      { status: 400 }
    );
  }

  const adminUser = await prisma.adminUser.findUnique({
    where: { id: admin.adminUserId },
    select: { id: true, email: true, passwordHash: true },
  });
  if (!adminUser) {
    return NextResponse.json({ error: "Admin account not found." }, { status: 404 });
  }

  const currentValid = adminUser.passwordHash
    ? verifyConfiguredAdminPassword(
        parsed.data.currentPassword,
        adminUser.passwordHash
      )
    : verifyConfiguredAdminPassword(parsed.data.currentPassword);

  if (!currentValid) {
    return NextResponse.json(
      { error: "Current password is incorrect." },
      { status: 400 }
    );
  }

  const newHash = hashAdminPassword(parsed.data.newPassword);

  await prisma.$transaction([
    prisma.adminUser.update({
      where: { id: adminUser.id },
      data: { passwordHash: newHash },
    }),
    prisma.adminSession.deleteMany({
      where: {
        adminUserId: adminUser.id,
        id: { not: admin.sessionId },
      },
    }),
  ]);

  await writeAdminAuditLog({
    adminEmail: admin.email,
    action: "admin.password_changed",
    target: adminUser.email,
    ip: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
