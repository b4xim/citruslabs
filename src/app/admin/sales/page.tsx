import Link from "next/link";
import { OrderStatus, Prisma } from "@prisma/client";
import { Download } from "lucide-react";
import { RevenueBarChart } from "@/components/admin/AdminCharts";
import { AdminFilterForm } from "@/components/admin/AdminFilterForm";
import { AdminOrderActions } from "@/components/admin/AdminOrderActions";
import { AdminShell } from "@/components/admin/AdminShell";
import { requireVerifiedAdminPage } from "@/lib/admin/auth";
import { getAdminApiBasePath, getAdminUiBasePath } from "@/lib/admin/gate";
import { aggregateRevenueByCurrency } from "@/lib/admin/metrics";
import { prisma } from "@/lib/db";
import { formatCurrencyAmount } from "@/lib/email/templates";
import { fromPrismaProvider } from "@/lib/payments";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;

export default async function AdminSalesPage({
  searchParams,
}: {
  searchParams: Promise<{
    provider?: string;
    tier?: string;
    status?: string;
    currency?: string;
    granularity?: string;
    page?: string;
  }>;
}) {
  const admin = await requireVerifiedAdminPage();
  const uiBase = getAdminUiBasePath();
  const apiBase = getAdminApiBasePath();
  const sp = await searchParams;

  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  const granularity =
    sp.granularity === "week" || sp.granularity === "month"
      ? sp.granularity
      : "day";

  const where: Prisma.OrderWhereInput = {
    ...(sp.provider ? { provider: sp.provider.toUpperCase() as any } : {}),
    ...(sp.tier ? { tier: sp.tier.toUpperCase() as any } : {}),
    ...(sp.status ? { status: sp.status.toUpperCase() as OrderStatus } : {}),
    ...(sp.currency ? { currency: sp.currency.toUpperCase() } : {}),
  };

  const [
    totalOrders,
    orders,
    paidByCurrency,
    paidByProviderCurrency,
    paidByTierCurrency,
    reversedCount,
    paidCount,
    dailySeriesRaw,
  ] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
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
        createdAt: true,
      },
    }),
    prisma.order.groupBy({
      by: ["currency"],
      where: { ...where, status: OrderStatus.PAID },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.order.groupBy({
      by: ["provider", "currency"],
      where: { ...where, status: OrderStatus.PAID },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.order.groupBy({
      by: ["tier", "currency"],
      where: { ...where, status: OrderStatus.PAID },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.order.count({
      where: {
        ...where,
        status: { in: [OrderStatus.REFUNDED, OrderStatus.DISPUTED] },
      },
    }),
    prisma.order.count({ where: { ...where, status: OrderStatus.PAID } }),
    prisma.$queryRaw<
      Array<{ bucket: Date; currency: string; total_amount: bigint }>
    >`
      SELECT
        DATE_TRUNC(${granularity}, COALESCE("paid_at", "created_at")) AS bucket,
        "currency",
        COALESCE(SUM("amount"), 0)::bigint AS total_amount
      FROM "orders"
      WHERE "status" = 'paid'
      GROUP BY 1, 2
      ORDER BY 1 ASC
      LIMIT 60
    `,
  ]);

  const totals = aggregateRevenueByCurrency(
    paidByCurrency.map((r) => ({
      currency: r.currency,
      amount: r._sum.amount ?? 0,
      count: r._count._all,
    }))
  );

  const avgUsd =
    totals.usdOrders > 0 ? Math.round(totals.usdMinor / totals.usdOrders) : 0;
  const avgInr =
    totals.inrOrders > 0 ? Math.round(totals.inrMinor / totals.inrOrders) : 0;

  const denom = paidCount + reversedCount;
  const refundRatePct = denom > 0 ? ((reversedCount / denom) * 100).toFixed(1) : "0.0";

  const usdChart = dailySeriesRaw
    .filter((r) => r.currency === "USD")
    .map((r) => ({
      bucket: new Date(r.bucket).toISOString().slice(0, 10),
      amountMajor: Number(r.total_amount) / 100,
    }));

  const inrChart = dailySeriesRaw
    .filter((r) => r.currency === "INR")
    .map((r) => ({
      bucket: new Date(r.bucket).toISOString().slice(0, 10),
      amountMajor: Number(r.total_amount) / 100,
    }));

  const totalPages = Math.max(1, Math.ceil(totalOrders / PAGE_SIZE));
  const exportQuery = new URLSearchParams({
    ...(sp.provider ? { provider: sp.provider } : {}),
    ...(sp.tier ? { tier: sp.tier } : {}),
    ...(sp.status ? { status: sp.status } : {}),
    ...(sp.currency ? { currency: sp.currency } : {}),
  }).toString();

  function buildPageHref(nextPage: number): string {
    const params = new URLSearchParams();
    if (sp.provider) params.set("provider", sp.provider);
    if (sp.tier) params.set("tier", sp.tier);
    if (sp.status) params.set("status", sp.status);
    if (sp.currency) params.set("currency", sp.currency);
    if (granularity) params.set("granularity", granularity);
    params.set("page", String(nextPage));
    return `${uiBase}/sales?${params.toString()}`;
  }

  return (
    <AdminShell
      adminEmail={admin.email}
      uiBasePath={uiBase}
      apiBasePath={apiBase}
      activeTab="sales"
      title="Sales & Revenue"
      subtitle="Separated USD and INR reporting, provider/tier breakdowns, and CSV export."
    >
      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">USD Revenue (AOV)</p>
          <p className="mt-2 text-xl font-semibold text-white sm:text-2xl">
            {formatCurrencyAmount(totals.usdMinor, "USD")}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">
            {totals.usdOrders} orders · AOV {formatCurrencyAmount(avgUsd, "USD")}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">INR Revenue (AOV)</p>
          <p className="mt-2 text-xl font-semibold text-[#FF7038] sm:text-2xl">
            {formatCurrencyAmount(totals.inrMinor, "INR")}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">
            {totals.inrOrders} orders · AOV {formatCurrencyAmount(avgInr, "INR")}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Refund / Dispute Rate</p>
          <p className="mt-2 text-xl font-semibold text-white sm:text-2xl">
            {refundRatePct}%
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">
            {reversedCount} reversed out of {denom}
          </p>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Export Filtered Orders</p>
          <a
            href={`${apiBase}/sales/export${exportQuery ? `?${exportQuery}` : ""}`}
            className="mt-3 inline-flex min-h-[38px] items-center justify-center gap-2 rounded-full bg-[#FF5416] px-4 py-2 text-xs font-medium text-white hover:bg-[#FF672F]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download CSV</span>
          </a>
        </div>
      </div>

      {/* Filters + Granularity */}
      <AdminFilterForm
        action={`${uiBase}/sales`}
        className="grid grid-cols-2 gap-2.5 rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6"
      >
        <select
          name="provider"
          defaultValue={sp.provider ?? ""}
          className="h-10 rounded-xl border border-white/10 bg-[#0B0B0B] px-3 text-xs text-white"
        >
          <option value="">All Providers</option>
          <option value="dodo">Dodo</option>
          <option value="razorpay">Razorpay</option>
        </select>

        <select
          name="tier"
          defaultValue={sp.tier ?? ""}
          className="h-10 rounded-xl border border-white/10 bg-[#0B0B0B] px-3 text-xs text-white"
        >
          <option value="">All Tiers</option>
          <option value="STARTER">Starter</option>
          <option value="PRO">Pro</option>
        </select>

        <select
          name="status"
          defaultValue={sp.status ?? ""}
          className="h-10 rounded-xl border border-white/10 bg-[#0B0B0B] px-3 text-xs text-white"
        >
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="paid">Paid</option>
          <option value="failed">Failed</option>
          <option value="refunded">Refunded</option>
          <option value="disputed">Disputed</option>
        </select>

        <select
          name="currency"
          defaultValue={sp.currency ?? ""}
          className="h-10 rounded-xl border border-white/10 bg-[#0B0B0B] px-3 text-xs text-white"
        >
          <option value="">All Currencies</option>
          <option value="USD">USD</option>
          <option value="INR">INR</option>
        </select>

        <select
          name="granularity"
          defaultValue={granularity}
          className="h-10 rounded-xl border border-white/10 bg-[#0B0B0B] px-3 text-xs text-white"
        >
          <option value="day">By Day</option>
          <option value="week">By Week</option>
          <option value="month">By Month</option>
        </select>

        <button
          type="submit"
          className="h-10 rounded-xl bg-[#FF5416] text-xs font-semibold text-white hover:bg-[#FF672F]"
        >
          Apply Filters
        </button>
      </AdminFilterForm>

      {/* Separate USD & INR Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-5">
          <h2 className="mb-3 text-sm font-semibold text-white">
            USD Revenue ({granularity})
          </h2>
          <RevenueBarChart data={usdChart} currency="USD" />
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-5">
          <h2 className="mb-3 text-sm font-semibold text-white">
            INR Revenue ({granularity})
          </h2>
          <RevenueBarChart data={inrChart} currency="INR" />
        </div>
      </div>

      {/* Breakdown by Provider & Tier */}
      <div className="grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-5">
          <h2 className="text-sm font-semibold text-white">By Provider</h2>
          <ul className="mt-3 divide-y divide-white/[0.06] text-xs">
            {paidByProviderCurrency.map((row) => (
              <li
                key={`${row.provider}-${row.currency}`}
                className="flex justify-between py-2.5"
              >
                <span className="uppercase text-neutral-300">
                  {fromPrismaProvider(row.provider)} · {row.currency}
                </span>
                <span className="font-medium text-white">
                  {formatCurrencyAmount(row._sum.amount ?? 0, row.currency)} (
                  {row._count._all})
                </span>
              </li>
            ))}
            {paidByProviderCurrency.length === 0 && (
              <li className="py-4 text-neutral-500">No paid orders.</li>
            )}
          </ul>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-5">
          <h2 className="text-sm font-semibold text-white">By Tier</h2>
          <ul className="mt-3 divide-y divide-white/[0.06] text-xs">
            {paidByTierCurrency.map((row) => (
              <li
                key={`${row.tier}-${row.currency}`}
                className="flex justify-between py-2.5"
              >
                <span className="text-neutral-300">
                  {row.tier} · {row.currency}
                </span>
                <span className="font-medium text-white">
                  {formatCurrencyAmount(row._sum.amount ?? 0, row.currency)} (
                  {row._count._all})
                </span>
              </li>
            ))}
            {paidByTierCurrency.length === 0 && (
              <li className="py-4 text-neutral-500">No paid orders.</li>
            )}
          </ul>
        </div>
      </div>

      {/* Paginated Orders Table */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
        <h2 className="text-sm font-semibold text-white">
          Orders ({totalOrders})
        </h2>

        {/* Mobile order cards */}
        <div className="mt-4 space-y-3 md:hidden">
          {orders.map((o) => (
            <div
              key={o.id}
              className="rounded-2xl border border-white/[0.08] bg-[#0B0B0B] p-3.5 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium text-white">
                    {o.customerEmail}
                  </p>
                  <p className="mt-0.5 text-[11px] uppercase text-neutral-400">
                    {fromPrismaProvider(o.provider)} · {o.tier}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-semibold text-white">
                    {formatCurrencyAmount(o.amount, o.currency)} {o.currency}
                  </p>
                  <span className="mt-0.5 inline-block rounded-full border border-white/10 bg-[#151515] px-2 py-0.5 text-[10px] uppercase text-neutral-300">
                    {o.status}
                  </span>
                </div>
              </div>

              <p className="mt-2 truncate font-mono text-[10px] text-neutral-500">
                {o.providerPaymentId ?? o.providerOrderId ?? o.id}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                <span className="text-[11px] text-neutral-500">
                  {o.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                </span>
                <AdminOrderActions
                  orderId={o.id}
                  status={o.status}
                  apiBasePath={apiBase}
                />
              </div>
            </div>
          ))}
          {orders.length === 0 && (
            <p className="py-6 text-center text-xs text-neutral-500">
              No matching orders.
            </p>
          )}
        </div>

        <div className="mt-4 hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-neutral-400">
              <tr>
                <th className="py-2.5 pr-4">Provider</th>
                <th className="py-2.5 pr-4">Provider ID</th>
                <th className="py-2.5 pr-4">Tier</th>
                <th className="py-2.5 pr-4">Amount</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 pr-4">Email</th>
                <th className="py-2.5 pr-4">Created</th>
                <th className="py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {orders.map((o) => (
                <tr key={o.id} className="text-neutral-200">
                  <td className="py-2.5 pr-4 uppercase">
                    {fromPrismaProvider(o.provider)}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-[11px] text-neutral-400">
                    {o.providerPaymentId ?? o.providerOrderId ?? o.id}
                  </td>
                  <td className="py-2.5 pr-4">{o.tier}</td>
                  <td className="py-2.5 pr-4 font-medium">
                    {formatCurrencyAmount(o.amount, o.currency)} {o.currency}
                  </td>
                  <td className="py-2.5 pr-4 uppercase">{o.status}</td>
                  <td className="py-2.5 pr-4">{o.customerEmail}</td>
                  <td className="py-2.5 pr-4 text-neutral-400">
                    {o.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                  </td>
                  <td className="py-2.5">
                    <AdminOrderActions
                      orderId={o.id}
                      status={o.status}
                      apiBasePath={apiBase}
                    />
                  </td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-neutral-500">
                    No matching orders.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex items-center justify-between text-xs text-neutral-400">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link
                href={buildPageHref(page - 1)}
                className="inline-flex min-h-[34px] items-center rounded-full border border-white/10 px-3.5 py-1 hover:text-white"
              >
                Previous
              </Link>
            )}
            {page < totalPages && (
              <Link
                href={buildPageHref(page + 1)}
                className="inline-flex min-h-[34px] items-center rounded-full border border-white/10 px-3.5 py-1 hover:text-white"
              >
                Next
              </Link>
            )}
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
