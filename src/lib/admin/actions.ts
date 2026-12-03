import { MembershipTier, OrderStatus, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { buildOrderConfirmationEmail } from "@/lib/email/templates";
import { fromPrismaProvider } from "@/lib/payments";
import { handleOrderReversal, RefundPolicy } from "@/lib/payments/entitlements";
import { writeAdminAuditLog } from "./audit";

export async function adminManualEntitlementAction(params: {
  adminEmail: string;
  userId: string;
  action: "grant" | "revoke";
  tier: MembershipTier;
  reason?: string;
  ip?: string | null;
  db?: PrismaClient;
}) {
  const db = params.db ?? prisma;
  const user = await db.user.findUnique({ where: { id: params.userId } });
  if (!user) throw new Error("User not found.");

  if (params.action === "grant") {
    const existing = await db.entitlement.findUnique({
      where: { userId_tier: { userId: user.id, tier: params.tier } },
    });
    if (existing) {
      await db.entitlement.update({
        where: { id: existing.id },
        data: {
          revokedAt: null,
          flaggedForReview: false,
          flagReason: null,
          grantedAt: new Date(),
        },
      });
    } else {
      await db.entitlement.create({
        data: {
          userId: user.id,
          tier: params.tier,
          grantedAt: new Date(),
        },
      });
    }
  } else {
    const existing = await db.entitlement.findUnique({
      where: { userId_tier: { userId: user.id, tier: params.tier } },
    });
    if (existing) {
      await db.entitlement.update({
        where: { id: existing.id },
        data: {
          revokedAt: new Date(),
          flagReason: params.reason ?? "admin_manual_revoke",
        },
      });
    }
  }

  await writeAdminAuditLog({
    adminEmail: params.adminEmail,
    action:
      params.action === "grant"
        ? "entitlement.manual_grant"
        : "entitlement.manual_revoke",
    target: `${user.email}:${params.tier}`,
    metadata: { userId: user.id, tier: params.tier, reason: params.reason },
    ip: params.ip,
    db,
  });

  return { ok: true };
}

export async function adminResendOrderEmailAction(params: {
  adminEmail: string;
  orderId: string;
  ip?: string | null;
  db?: PrismaClient;
  sendEmailFn?: typeof sendEmail;
}) {
  const db = params.db ?? prisma;
  const mailer = params.sendEmailFn ?? sendEmail;
  const order = await db.order.findUnique({ where: { id: params.orderId } });

  if (!order) throw new Error("Order not found.");
  if (order.status !== OrderStatus.PAID) {
    throw new Error("Only paid orders can have confirmation emails resent.");
  }

  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  const mail = buildOrderConfirmationEmail({
    orderId: order.id,
    tier: order.tier,
    amount: order.amount,
    currency: order.currency,
    provider: fromPrismaProvider(order.provider),
    appUrl,
  });

  await mailer({
    to: order.customerEmail,
    ...mail,
  });

  await writeAdminAuditLog({
    adminEmail: params.adminEmail,
    action: "order.resend_email",
    target: order.id,
    metadata: { customerEmail: order.customerEmail, tier: order.tier },
    ip: params.ip,
    db,
  });

  return { ok: true };
}

export async function adminMarkOrderRefundedAction(params: {
  adminEmail: string;
  orderId: string;
  reason?: string;
  policy?: RefundPolicy;
  ip?: string | null;
  db?: PrismaClient;
}) {
  const db = params.db ?? prisma;
  const reversal = await handleOrderReversal(params.orderId, "refunded", {
    policy: params.policy,
    db,
  });

  await writeAdminAuditLog({
    adminEmail: params.adminEmail,
    action: "order.mark_refunded",
    target: params.orderId,
    metadata: {
      reason: params.reason ?? "admin_record_only",
      policyApplied: reversal.policyApplied,
      entitlementAffected: reversal.entitlementAffected,
    },
    ip: params.ip,
    db,
  });

  return reversal;
}
