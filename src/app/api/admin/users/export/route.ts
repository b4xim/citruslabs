import { NextRequest, NextResponse } from "next/server";
import { writeAdminAuditLog } from "@/lib/admin/audit";
import { requireVerifiedAdminApi } from "@/lib/admin/auth";
import { resolveHighestActiveTier } from "@/lib/auth/entitlements";
import { prisma } from "@/lib/db";
import { parseContactNameParts } from "@/lib/email/audience";
import { getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

type ExportScope = "opted_in" | "free_opted_in" | "all";

function csvEscape(val: string | number | boolean | null | undefined): string {
  let s = val === null || val === undefined ? "" : String(val);
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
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
  const rawScope = (sp.get("scope") ?? "opted_in").toLowerCase();
  const scope: ExportScope =
    rawScope === "free_opted_in"
      ? "free_opted_in"
      : rawScope === "all"
        ? "all"
        : "opted_in";
  const q = sp.get("q")?.trim() ?? "";

  const users = await prisma.user.findMany({
    where: {
      ...(scope !== "all" ? { marketingOptIn: true } : {}),
      ...(q ? { email: { contains: q, mode: "insensitive" } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 10000,
    include: {
      entitlements: {
        select: { tier: true, revokedAt: true },
      },
      _count: {
        select: { orders: true },
      },
    },
  });

  const rows = users
    .map((u) => ({
      ...u,
      tier: resolveHighestActiveTier(u.entitlements),
    }))
    .filter((u) => (scope === "free_opted_in" ? u.tier === "FREE" : true));

  const headers = [
    "email",
    "first_name",
    "last_name",
    "name",
    "tier",
    "marketing_opt_in",
    "marketing_opt_in_at",
    "orders_count",
    "created_at",
  ];

  const lines = [
    headers.join(","),
    ...rows.map((u) => {
      const { firstName, lastName } = parseContactNameParts(u.name);
      return [
        u.email.toLowerCase(),
        firstName ?? "",
        lastName ?? "",
        u.name ?? "",
        u.tier,
        u.marketingOptIn ? "true" : "false",
        u.marketingOptInAt?.toISOString() ?? "",
        u._count.orders,
        u.createdAt.toISOString(),
      ]
        .map(csvEscape)
        .join(",");
    }),
  ];

  await writeAdminAuditLog({
    adminEmail: admin.email,
    action: "users.csv_export",
    target: `scope=${scope},count=${rows.length}`,
    ip: getClientIp(req),
  });

  const filename =
    scope === "free_opted_in"
      ? "citruslabs-free-subscribers.csv"
      : scope === "opted_in"
        ? "citruslabs-subscribers.csv"
        : "citruslabs-all-users.csv";

  return new NextResponse(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
