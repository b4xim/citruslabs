import { AdminRole } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { writeAdminAuditLog } from "@/lib/admin/audit";
import { hashAdminPassword, requireSuperAdminApi } from "@/lib/admin/auth";
import { prisma } from "@/lib/db";
import { getClientIp } from "@/lib/rate-limit";

const AdminUserActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("toggle_active"),
    isActive: z.boolean(),
  }),
  z.object({
    action: z.literal("set_role"),
    role: z.nativeEnum(AdminRole),
  }),
  z.object({
    action: z.literal("reset_password"),
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128),
  }),
  z.object({
    action: z.literal("reset_totp"),
  }),
]);

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireSuperAdminApi(req);
  if (!guard.ok) {
    return NextResponse.json(
      {
        error:
          guard.status === 404
            ? "Not found"
            : "Superadmin permissions required.",
      },
      { status: guard.status }
    );
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = AdminUserActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid action." },
      { status: 400 }
    );
  }

  const target = await prisma.adminUser.findUnique({
    where: { id },
    select: { id: true, email: true, role: true, isActive: true },
  });
  if (!target) {
    return NextResponse.json({ error: "Admin user not found." }, { status: 404 });
  }

  const data = parsed.data;
  const ip = getClientIp(req);

  if (data.action === "toggle_active") {
    if (target.id === guard.admin.adminUserId && !data.isActive) {
      return NextResponse.json(
        { error: "You cannot disable your own currently active account." },
        { status: 400 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.adminUser.update({
        where: { id: target.id },
        data: { isActive: data.isActive },
      });
      if (!data.isActive) {
        await tx.adminSession.deleteMany({ where: { adminUserId: target.id } });
      }
    });

    await writeAdminAuditLog({
      adminEmail: guard.admin.email,
      action: data.isActive ? "admin.user_enabled" : "admin.user_disabled",
      target: target.email,
      metadata: { targetAdminId: target.id },
      ip,
    });

    return NextResponse.json({ ok: true });
  }

  if (data.action === "set_role") {
    if (
      target.id === guard.admin.adminUserId &&
      data.role !== AdminRole.SUPERADMIN
    ) {
      return NextResponse.json(
        { error: "You cannot demote your own superadmin role." },
        { status: 400 }
      );
    }

    await prisma.adminUser.update({
      where: { id: target.id },
      data: { role: data.role },
    });

    await writeAdminAuditLog({
      adminEmail: guard.admin.email,
      action: "admin.user_role_updated",
      target: target.email,
      metadata: { targetAdminId: target.id, role: data.role },
      ip,
    });

    return NextResponse.json({ ok: true });
  }

  if (data.action === "reset_password") {
    await prisma.$transaction([
      prisma.adminUser.update({
        where: { id: target.id },
        data: {
          passwordHash: hashAdminPassword(data.newPassword),
          failedAttempts: 0,
          lockedUntil: null,
        },
      }),
      prisma.adminSession.deleteMany({ where: { adminUserId: target.id } }),
    ]);

    await writeAdminAuditLog({
      adminEmail: guard.admin.email,
      action: "admin.user_password_reset",
      target: target.email,
      metadata: { targetAdminId: target.id },
      ip,
    });

    return NextResponse.json({ ok: true });
  }

  // reset_totp
  await prisma.$transaction([
    prisma.adminUser.update({
      where: { id: target.id },
      data: {
        totpEnabled: false,
        totpSecretEncrypted: null,
        failedAttempts: 0,
        lockedUntil: null,
      },
    }),
    prisma.adminRecoveryCode.deleteMany({ where: { adminUserId: target.id } }),
    prisma.adminSession.deleteMany({ where: { adminUserId: target.id } }),
  ]);

  await writeAdminAuditLog({
    adminEmail: guard.admin.email,
    action: "admin.user_totp_reset",
    target: target.email,
    metadata: { targetAdminId: target.id },
    ip,
  });

  return NextResponse.json({ ok: true });
}
