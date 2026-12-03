import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { writeAdminAuditLog } from "@/lib/admin/audit";
import { requireSuperAdminApi } from "@/lib/admin/auth";
import { prisma } from "@/lib/db";
import { getClientIp } from "@/lib/rate-limit";
import { DEFAULT_MAINTENANCE_MESSAGE } from "@/lib/settings";

const MaintenanceSchema = z.object({
  maintenanceMode: z.boolean(),
  maintenanceMessage: z
    .string()
    .trim()
    .max(500, "Maintenance message must be 500 characters or less.")
    .optional()
    .default(DEFAULT_MAINTENANCE_MESSAGE),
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

  const parsed = MaintenanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload." },
      { status: 400 }
    );
  }

  const message =
    parsed.data.maintenanceMessage.trim() || DEFAULT_MAINTENANCE_MESSAGE;

  const updated = await prisma.siteSettings.upsert({
    where: { id: "default" },
    update: {
      maintenanceMode: parsed.data.maintenanceMode,
      maintenanceMessage: message,
      updatedBy: guard.admin.email,
    },
    create: {
      id: "default",
      maintenanceMode: parsed.data.maintenanceMode,
      maintenanceMessage: message,
      updatedBy: guard.admin.email,
    },
  });

  await writeAdminAuditLog({
    adminEmail: guard.admin.email,
    action: updated.maintenanceMode
      ? "admin.maintenance_enabled"
      : "admin.maintenance_disabled",
    target: "site_settings",
    metadata: {
      maintenanceMode: updated.maintenanceMode,
      maintenanceMessage: updated.maintenanceMessage,
    },
    ip: getClientIp(req),
  });

  return NextResponse.json({
    ok: true,
    maintenanceMode: updated.maintenanceMode,
    maintenanceMessage: updated.maintenanceMessage,
  });
}
