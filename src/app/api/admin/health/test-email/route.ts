import { MembershipTier } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { writeAdminAuditLog } from "@/lib/admin/audit";
import { requireVerifiedAdminApi } from "@/lib/admin/auth";
import { prisma } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import {
  buildOrderConfirmationEmail,
  buildPaymentFailedEmail,
} from "@/lib/email/templates";
import { getClientIp } from "@/lib/rate-limit";

const TestEmailSchema = z.object({
  toEmail: z
    .string()
    .trim()
    .email("Please enter a valid recipient email address.")
    .toLowerCase(),
  scenario: z.enum([
    "order_success",
    "payment_failed",
    "simulate_delivery_failure",
  ]),
  tier: z.nativeEnum(MembershipTier).optional().default(MembershipTier.PRO),
  currency: z.enum(["USD", "INR"]).optional().default("USD"),
});

function getSampleOrderAmount(tier: MembershipTier, currency: "USD" | "INR"): number {
  if (currency === "INR") {
    return tier === MembershipTier.PRO ? 149900 : 49900;
  }
  return tier === MembershipTier.PRO ? 2400 : 900;
}

export async function POST(req: NextRequest) {
  const admin = await requireVerifiedAdminApi(req);
  if (!admin) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = TestEmailSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid test email request." },
      { status: 400 }
    );
  }

  const { toEmail, scenario, tier, currency } = parsed.data;
  const appUrl = process.env.APP_URL ?? "https://citruslabs.co";
  const amount = getSampleOrderAmount(tier, currency);
  const paymentProvider = currency === "INR" ? "razorpay" : "dodo";
  const configuredMailProvider =
    (process.env.EMAIL_PROVIDER ?? "smtp").toLowerCase() === "resend" &&
    process.env.RESEND_API_KEY
      ? "resend"
      : process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
        ? "smtp"
        : "console";

  if (scenario === "simulate_delivery_failure") {
    const simulatedError =
      "Simulated delivery failure test triggered from Admin System Health.";
    const subject = "[TEST] Simulated Transactional Delivery Failure";

    await prisma.emailLog.create({
      data: {
        toEmail,
        subject,
        provider: configuredMailProvider,
        status: "failed",
        error: simulatedError,
      },
    });

    await writeAdminAuditLog({
      adminEmail: admin.email,
      action: "admin.test_email_failure_simulated",
      target: toEmail,
      metadata: { scenario, provider: configuredMailProvider },
      ip: getClientIp(req),
    });

    return NextResponse.json({
      ok: true,
      scenario,
      simulatedFailure: true,
      provider: configuredMailProvider,
      status: "failed",
      error: simulatedError,
    });
  }

  const mail =
    scenario === "payment_failed"
      ? buildPaymentFailedEmail({
          orderId: "ord_test_preview",
          tier,
          amount,
          currency,
          provider: paymentProvider,
          reason: "Test payment authorization failure (Admin diagnostics).",
          appUrl,
        })
      : buildOrderConfirmationEmail({
          orderId: "ord_test_preview",
          tier,
          amount,
          currency,
          provider: paymentProvider,
          appUrl,
        });

  const subject = `[TEST] ${mail.subject}`;

  try {
    const result = await sendEmail({
      to: toEmail,
      subject,
      html: mail.html,
      text: mail.text,
    });

    await writeAdminAuditLog({
      adminEmail: admin.email,
      action: "admin.test_email_sent",
      target: toEmail,
      metadata: {
        scenario,
        tier,
        currency,
        provider: result.provider,
        messageId: result.messageId ?? null,
      },
      ip: getClientIp(req),
    });

    return NextResponse.json({
      ok: true,
      scenario,
      provider: result.provider,
      messageId: result.messageId ?? null,
      status: "sent",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);

    await writeAdminAuditLog({
      adminEmail: admin.email,
      action: "admin.test_email_failed",
      target: toEmail,
      metadata: { scenario, provider: configuredMailProvider, error: message },
      ip: getClientIp(req),
    });

    return NextResponse.json(
      {
        ok: false,
        scenario,
        provider: configuredMailProvider,
        status: "failed",
        error: message,
      },
      { status: 502 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await requireVerifiedAdminApi(req);
  if (!admin) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const deleted = await prisma.emailLog.deleteMany({
    where: { subject: { startsWith: "[TEST]" } },
  });

  await writeAdminAuditLog({
    adminEmail: admin.email,
    action: "admin.test_email_logs_cleared",
    target: `count=${deleted.count}`,
    ip: getClientIp(req),
  });

  return NextResponse.json({ ok: true, deletedCount: deleted.count });
}
