import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminServerStorageCard } from "@/components/admin/AdminServerStorageCard";
import { AdminShell } from "@/components/admin/AdminShell";
import { getCurrentAdminSession } from "@/lib/admin/auth";
import {
  getAdminApiBasePath,
  getAdminUiBasePath,
  isRequestOnAdminHost,
} from "@/lib/admin/gate";
import { DateRangeKey, getOverviewMetrics } from "@/lib/admin/metrics";
import { prisma } from "@/lib/db";
import { formatCurrencyAmount } from "@/lib/email/templates";
import { getServerDiskStats } from "@/lib/storage";

export const dynamic = "force-dynamic";

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function DeltaBadge({ delta }: { delta: number | null }) {
  if (delta === null) {
    return <span className="text-[11px] text-neutral-500">vs prev period: n/a</span>;
  }
  const positive = delta >= 0;
  return (
    <span
      className={`text-[11px] font-medium ${
        positive ? "text-emerald-400" : "text-red-400"
      }`}
    >
      {positive ? `+${delta}%` : `${delta}%`} vs prev period
    </span>
  );
}

export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const reqHeaders = await headers();
  const host = reqHeaders.get("x-forwarded-host") ?? reqHeaders.get("host");
  if (!isRequestOnAdminHost(host, process.env.ADMIN_HOST)) {
    notFound();
  }

  const uiBase = getAdminUiBasePath();
  const apiBase = getAdminApiBasePath();
  const session = await getCurrentAdminSession();
  if (!session) redirect(`${uiBase}/login`);
  if (!session.totpVerified) redirect(`${uiBase}/totp`);

  const sp = await searchParams;
  const range: DateRangeKey =
    sp.range === "today" ||
    sp.range === "7d" ||
    sp.range === "30d" ||
    sp.range === "90d" ||
    sp.range === "all"
      ? sp.range
      : "30d";

  const [metrics, recentAudit, diskStats] = await Promise.all([
    getOverviewMetrics(range),
    prisma.adminAuditLog.findMany({
      orderBy: { timestamp: "desc" },
      take: 10,
    }),
    getServerDiskStats(),
  ]);

  const RANGES: Array<{ key: DateRangeKey; label: string }> = [
    { key: "today", label: "Today" },
    { key: "7d", label: "7 Days" },
    { key: "30d", label: "30 Days" },
    { key: "90d", label: "90 Days" },
    { key: "all", label: "All Time" },
  ];

  return (
    <AdminShell
      adminEmail={session.email}
      uiBasePath={uiBase}
      apiBasePath={apiBase}
      activeTab="overview"
      title="Overview"
      subtitle="USD and INR revenues are tracked separately and never summed."
    >
      {/* Date Range Switcher */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
        {RANGES.map((r) => (
          <Link
            key={r.key}
            href={`${uiBase}?range=${r.key}`}
            className={`inline-flex min-h-[36px] shrink-0 items-center rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              range === r.key
                ? "bg-white text-black"
                : "border border-white/10 bg-[#151515] text-neutral-300 hover:border-white/25"
            }`}
          >
            {r.label}
          </Link>
        ))}
      </div>

      {/* Separated USD & INR Revenue Grid */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        {[
          { label: "Revenue Today", data: metrics.revenueWindows.today },
          { label: "Revenue (7 Days)", data: metrics.revenueWindows.sevenDays },
          { label: "Revenue (30 Days)", data: metrics.revenueWindows.thirtyDays },
          { label: "Revenue (All Time)", data: metrics.revenueWindows.allTime },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5"
          >
            <p className="text-xs font-medium text-neutral-400">{card.label}</p>
            <div className="mt-3 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-neutral-500">USD (Dodo)</span>
                <span className="text-lg font-semibold text-white">
                  {formatCurrencyAmount(card.data.usdMinor, "USD")}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-neutral-500">INR (Razorpay)</span>
                <span className="text-lg font-semibold text-[#FF7038]">
                  {formatCurrencyAmount(card.data.inrMinor, "INR")}
                </span>
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* Period KPIs with Previous-Period Comparison */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Paid Orders</p>
          <p className="mt-2 text-2xl font-semibold text-white sm:text-3xl">
            {metrics.kpis.orders.current}
          </p>
          <div className="mt-2">
            <DeltaBadge delta={metrics.kpis.orders.deltaPct} />
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">New Free Signups</p>
          <p className="mt-2 text-2xl font-semibold text-white sm:text-3xl">
            {metrics.kpis.signups.current}
          </p>
          <div className="mt-2">
            <DeltaBadge delta={metrics.kpis.signups.deltaPct} />
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Downloads</p>
          <p className="mt-2 text-2xl font-semibold text-white sm:text-3xl">
            {metrics.kpis.downloads.current}
          </p>
          <div className="mt-2">
            <DeltaBadge delta={metrics.kpis.downloads.deltaPct} />
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Active Pro Users</p>
          <p className="mt-2 text-2xl font-semibold text-[#FF7038] sm:text-3xl">
            {metrics.kpis.activeProUsers}
          </p>
          <p className="mt-2 text-[11px] text-neutral-500">
            Non-revoked Pro entitlements
          </p>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Refunds &amp; Disputes</p>
          <p className="mt-2 text-xl font-semibold text-white sm:text-2xl">
            {metrics.kpis.refundsAndDisputes}
          </p>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Rate-Limit Hits</p>
          <p className="mt-2 text-xl font-semibold text-white sm:text-2xl">
            {metrics.kpis.rateLimitHits}
          </p>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Master Storage Used</p>
          <p className="mt-2 text-xl font-semibold text-white sm:text-2xl">
            {formatBytes(metrics.kpis.storageBytesUsed)}
          </p>
        </div>
        <AdminServerStorageCard disk={diskStats} />
      </section>

      {/* Audit Log Preview */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
        <h2 className="text-sm font-semibold text-white">
          Recent Admin Audit Trail
        </h2>

        {/* Mobile stacked cards */}
        <div className="mt-4 space-y-2.5 md:hidden">
          {recentAudit.map((row) => (
            <div
              key={row.id}
              className="rounded-xl border border-white/[0.06] bg-[#0B0B0B] p-3.5 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-mono font-medium text-[#FF7038]">
                  {row.action}
                </span>
                <span className="shrink-0 text-[11px] text-neutral-500">
                  {row.timestamp.toISOString().slice(0, 16).replace("T", " ")}
                </span>
              </div>
              <p className="mt-1.5 truncate text-neutral-200">{row.adminEmail}</p>
              <p className="mt-0.5 break-all font-mono text-[11px] text-neutral-400">
                {row.target}
              </p>
            </div>
          ))}
          {recentAudit.length === 0 && (
            <p className="py-6 text-center text-xs text-neutral-500">
              No audit entries yet.
            </p>
          )}
        </div>

        <div className="mt-4 hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-neutral-400">
              <tr>
                <th className="py-2.5 pr-4">Admin</th>
                <th className="py-2.5 pr-4">Action</th>
                <th className="py-2.5 pr-4">Target</th>
                <th className="py-2.5">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {recentAudit.map((row) => (
                <tr key={row.id} className="text-neutral-200">
                  <td className="py-2.5 pr-4">{row.adminEmail}</td>
                  <td className="py-2.5 pr-4 font-mono text-[#FF7038]">
                    {row.action}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-[11px] text-neutral-400">
                    {row.target}
                  </td>
                  <td className="py-2.5 text-neutral-400">
                    {row.timestamp.toISOString().slice(0, 19).replace("T", " ")}
                  </td>
                </tr>
              ))}
              {recentAudit.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-neutral-500">
                    No audit entries yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </AdminShell>
  );
}
