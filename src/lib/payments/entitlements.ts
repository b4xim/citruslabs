import { MembershipTier, OrderStatus, Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";

export type RefundPolicy = "revoke" | "flag";

export function getRefundPolicy(env: NodeJS.ProcessEnv = process.env): RefundPolicy {
  return env.REFUND_POLICY === "flag" ? "flag" : "revoke";
}

export interface GrantEntitlementResult {
  granted: boolean;
  alreadyPaid: boolean;
  shouldSendConfirmationEmail: boolean;
  orderId: string;
  userId: string;
  tier: MembershipTier;
  reason?: string;
}

/**
 * Shared idempotent entitlement granter used by every payment provider.
 * Running it multiple times for the same paid order never creates duplicate
 * entitlements or triggers duplicate confirmation emails.
 */
export async function grantEntitlement(
  orderId: string,
  db: PrismaClient = prisma
): Promise<GrantEntitlementResult> {
  return db.$transaction(async (tx: Prisma.TransactionClient) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
    });

    if (!order) {
      throw new Error(`Order not found for entitlement grant: ${orderId}`);
    }

    if (
      order.status === OrderStatus.REFUNDED ||
      order.status === OrderStatus.DISPUTED
    ) {
      return {
        granted: false,
        alreadyPaid: false,
        shouldSendConfirmationEmail: false,
        orderId: order.id,
        userId: order.userId,
        tier: order.tier,
        reason: `order_status_${order.status.toLowerCase()}`,
      };
    }

    const wasAlreadyPaid = order.status === OrderStatus.PAID;

    if (!wasAlreadyPaid) {
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.PAID,
          paidAt: order.paidAt ?? new Date(),
        },
      });
    }

    const existingEntitlement = await tx.entitlement.findUnique({
      where: {
        userId_tier: {
          userId: order.userId,
          tier: order.tier,
        },
      },
    });

    if (!existingEntitlement) {
      await tx.entitlement.create({
        data: {
          userId: order.userId,
          tier: order.tier,
          orderId: order.id,
          grantedAt: new Date(),
        },
      });
    } else if (
      existingEntitlement.revokedAt !== null ||
      existingEntitlement.flaggedForReview
    ) {
      await tx.entitlement.update({
        where: { id: existingEntitlement.id },
        data: {
          orderId: order.id,
          revokedAt: null,
          flaggedForReview: false,
          flagReason: null,
        },
      });
    }

    // Atomically claim confirmation email sending so concurrent webhooks never double-send
    const emailClaim = await tx.order.updateMany({
      where: {
        id: order.id,
        confirmationEmailSentAt: null,
      },
      data: {
        confirmationEmailSentAt: new Date(),
      },
    });

    return {
      granted: true,
      alreadyPaid: wasAlreadyPaid,
      shouldSendConfirmationEmail: emailClaim.count === 1,
      orderId: order.id,
      userId: order.userId,
      tier: order.tier,
    };
  });
}

export interface ReversalResult {
  orderId: string;
  newStatus: OrderStatus;
  policyApplied: RefundPolicy;
  entitlementAffected: boolean;
}

export async function handleOrderReversal(
  orderId: string,
  kind: "refunded" | "disputed",
  options: { policy?: RefundPolicy; db?: PrismaClient } = {}
): Promise<ReversalResult> {
  const db = options.db ?? prisma;
  const policy = options.policy ?? getRefundPolicy();
  const targetStatus =
    kind === "disputed" ? OrderStatus.DISPUTED : OrderStatus.REFUNDED;

  return db.$transaction(async (tx: Prisma.TransactionClient) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
    });

    if (!order) {
      throw new Error(`Order not found for reversal: ${orderId}`);
    }

    await tx.order.update({
      where: { id: order.id },
      data: { status: targetStatus },
    });

    const entitlement = await tx.entitlement.findUnique({
      where: {
        userId_tier: {
          userId: order.userId,
          tier: order.tier,
        },
      },
    });

    let entitlementAffected = false;
    if (entitlement) {
      if (policy === "revoke") {
        await tx.entitlement.update({
          where: { id: entitlement.id },
          data: {
            revokedAt: entitlement.revokedAt ?? new Date(),
            flagReason: kind,
          },
        });
      } else {
        await tx.entitlement.update({
          where: { id: entitlement.id },
          data: {
            flaggedForReview: true,
            flagReason: kind,
          },
        });
      }
      entitlementAffected = true;
    }

    console.info(
      `[payments] Reversal applied orderId=${order.id} kind=${kind} policy=${policy} entitlementAffected=${entitlementAffected}`
    );

    return {
      orderId: order.id,
      newStatus: targetStatus,
      policyApplied: policy,
      entitlementAffected,
    };
  });
}
