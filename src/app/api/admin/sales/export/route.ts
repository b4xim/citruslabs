import { NextRequest, NextResponse } from "next/server";
import { OrderStatus } from "@prisma/client";
import { writeAdminAuditLog } from "@/lib/admin/audit";
import { requireVerifiedAdminApi } from "@/lib/admin/auth";
import { prisma } from "@/lib/db";
import { fromPrismaProvider } from "@/lib/payments";
import { getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

function csvEscape(val: string | number | null | undefined): string {
  const s = val === null || val === undefined ? "" : String(val);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(req: NextRequest) {
  const admin = await requireVerifiedAdminApi(req);
  if (!admin) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const sp = req.nextUrl.searchParams;
  const provider = sp.get("provider") || undefined;
  const status = sp.get("status") || undefined;
  const tier = sp.get("tier") || undefined;
  const currency = sp.get("currency") || undefined;

  const orders = await prisma.order.findMany({
    where: {
      ...(provider ? { provider: provider.toUpperCase() as any } : {}),
      ...(status ? { status: status.toUpperCase() as OrderStatus } : {}),
      ...(tier ? { tier: tier.toUpperCase() as any } : {}),
      ...(currency ? { currency: currency.toUpperCase() } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 5000,
    select: {
      id: true,
      provider: true,
      providerOrderId: true,
      providerPaymentId: true,
      tier: true,
      currency: true,
      amount: true,
      status: true,
      customerEmail: true,
      utmSource: true,
      utmMedium: true,
      utmCampaign: true,
      createdAt: true,
      paidAt: true,
    },
  });

  const headers = [
    "order_id",
    "provider",
    "provider_order_id",
    "provider_payment_id",
    "tier",
    "currency",
    "amount_minor",
    "status",
    "customer_email",
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "created_at",
    "paid_at",
  ];

  const lines = [
    headers.join(","),
    ...orders.map((o) =>
      [
        o.id,
        fromPrismaProvider(o.provider),
        o.providerOrderId,
        o.providerPaymentId,
        o.tier,
        o.currency,
        o.amount,
        o.status,
        o.customerEmail,
        o.utmSource,
        o.utmMedium,
        o.utmCampaign,
        o.createdAt.toISOString(),
        o.paidAt?.toISOString() ?? "",
      ]
        .map(csvEscape)
        .join(",")
    ),
  ];

  await writeAdminAuditLog({
    adminEmail: admin.email,
    action: "sales.csv_export",
    target: `count=${orders.length}`,
    ip: getClientIp(req),
  });

  return new NextResponse(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="citruslabs-orders.csv"',
      "Cache-Control": "no-store",
    },
  });
}
