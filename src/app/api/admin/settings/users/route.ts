import { AdminRole } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { writeAdminAuditLog } from "@/lib/admin/audit";
import { hashAdminPassword, requireSuperAdminApi } from "@/lib/admin/auth";
import { prisma } from "@/lib/db";
import { getClientIp } from "@/lib/rate-limit";

const CreateAdminUserSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").toLowerCase(),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "User ID must be at least 2 characters.")
    .max(40, "User ID must be 40 characters or less.")
    .regex(
      /^[a-z0-9._-]+$/,
      "User ID may only contain lowercase letters, numbers, dots, hyphens, or underscores."
    ),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password is too long."),
  role: z.nativeEnum(AdminRole).optional().default(AdminRole.ADMIN),
});

export async function POST(req: NextRequest) {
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = CreateAdminUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid admin user details." },
      { status: 400 }
    );
  }

  const { email, username, password, role } = parsed.data;

  const conflict = await prisma.adminUser.findFirst({
    where: {
      OR: [{ email }, { username }],
    },
    select: { id: true, email: true, username: true },
  });

  if (conflict) {
    return NextResponse.json(
      {
        error:
          conflict.email === email
            ? "An admin user with this email already exists."
            : "An admin user with this User ID already exists.",
      },
      { status: 409 }
    );
  }

  const created = await prisma.adminUser.create({
    data: {
      email,
      username,
      passwordHash: hashAdminPassword(password),
      role,
      isActive: true,
      totpEnabled: false,
    },
    select: {
      id: true,
      email: true,
      username: true,
      role: true,
      isActive: true,
      totpEnabled: true,
      createdAt: true,
    },
  });

  await writeAdminAuditLog({
    adminEmail: guard.admin.email,
    action: "admin.user_created",
    target: created.email,
    metadata: {
      createdAdminId: created.id,
      username: created.username,
      role: created.role,
    },
    ip: getClientIp(req),
  });

  return NextResponse.json({ ok: true, adminUser: created }, { status: 201 });
}
