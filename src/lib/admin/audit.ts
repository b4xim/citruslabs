import { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";

export async function writeAdminAuditLog(params: {
  adminEmail: string;
  action: string;
  target: string;
  metadata?: Record<string, unknown>;
  ip?: string | null;
  db?: PrismaClient;
}): Promise<void> {
  const db = params.db ?? prisma;
  await db.adminAuditLog.create({
    data: {
      adminEmail: params.adminEmail.toLowerCase(),
      action: params.action,
      target: params.target,
      metadata: (params.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      ip: params.ip ?? null,
    },
  });
}
