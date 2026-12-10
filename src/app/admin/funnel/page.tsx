import { FunnelBarChart } from "@/components/admin/AdminCharts";
import { AdminShell } from "@/components/admin/AdminShell";
import { requireVerifiedAdminPage } from "@/lib/admin/auth";
import { getAdminApiBasePath, getAdminUiBasePath } from "@/lib/admin/gate";
import { prisma } from "@/lib/db";
import { formatCurrencyAmount } from "@/lib/email/templates";

export const dynamic = "force-dynamic";

function pct(num: number, den: number): string {
  if (den <= 0) return "0.0%";
  return `${((num / den) * 100).toFixed(1)}%`;
}

export default async function AdminFunnelPage() {
  const admin = await requireVerifiedAdminPage();
  const uiBase = getAdminUiBasePath();
  const apiBase = getAdminApiBasePath();

  const [
    eventCountsRaw,
    totalSignups,
    paidOrdersCount,
    channelEventsRaw,
    channelSignupsRaw,
    channelOrdersRaw,
  ] = await Promise.all([
    prisma.$queryRaw<Array<{ event_type: string; sessions: number }>>`
      SELECT "event_type"::text AS event_type, COUNT(DISTINCT "anon_session_id")::int AS sessions
      FROM "events"
      GROUP BY "event_type"
    `,
    prisma.emailSignup.count(),
    prisma.order.count({ where: { status: "PAID" } }),
    prisma.$queryRaw<
      Array<{ source: string; referrer: string; visitors: number; checkouts: number }>
    >`
      SELECT
        COALESCE(NULLIF("utm_source", ''), '(direct)') AS source,
        COALESCE(NULLIF("referrer_domain", ''), '(none)') AS referrer,
        COUNT(DISTINCT CASE WHEN "event_type" = 'page_view' THEN "anon_session_id" END)::int AS visitors,
        COUNT(DISTINCT CASE WHEN "event_type" = 'checkout_started' THEN "anon_session_id" END)::int AS checkouts
      FROM "events"
      GROUP BY 1, 2
      ORDER BY visitors DESC
      LIMIT 40
    `,
    prisma.$queryRaw<
      Array<{ source: string; referrer: string; signups: number }>
    >`
      SELECT
        COALESCE(NULLIF("utm_source", ''), '(direct)') AS source,
        COALESCE(NULLIF("referrer_domain", ''), '(none)') AS referrer,
        COUNT(*)::int AS signups
      FROM "email_signups"
      GROUP BY 1, 2
    `,
    prisma.$queryRaw<
      Array<{
        source: string;
        referrer: string;
        orders: number;
        usd_minor: bigint;
        inr_minor: bigint;
      }>
    >`
      SELECT
        COALESCE(NULLIF("utm_source", ''), '(direct)') AS source,
        COALESCE(NULLIF("referrer_domain", ''), '(none)') AS referrer,
        COUNT(*)::int AS orders,
        COALESCE(SUM(CASE WHEN "currency" = 'USD' THEN "amount" ELSE 0 END), 0)::bigint AS usd_minor,
        COALESCE(SUM(CASE WHEN "currency" = 'INR' THEN "amount" ELSE 0 END), 0)::bigint AS inr_minor
      FROM "orders"
      WHERE "status" = 'paid'
      GROUP BY 1, 2
    `,
  ]);

  const byType = new Map(eventCountsRaw.map((r) => [r.event_type, r.sessions]));
  const visitors = byType.get("page_view") ?? 0;
  const trackedSignups = byType.get("signup") ?? 0;
  const checkouts = byType.get("checkout_started") ?? 0;
  const purchases = Math.max(byType.get("purchase") ?? 0, paidOrdersCount);
  const signupsDisplay = Math.max(trackedSignups, totalSignups);

  const funnelChartData = [
    { stage: "Visitors", count: visitors },
    { stage: "Free Signups", count: signupsDisplay },
    { stage: "Checkout Starts", count: checkouts },
    { stage: "Purchases", count: purchases },
  ];

  type ChannelRow = {
    key: string;
    source: string;
    referrer: string;
    visitors: number;
    signups: number;
    checkouts: number;
    orders: number;
    usdMinor: number;
    inrMinor: number;
  };

  const channels = new Map<string, ChannelRow>();
  const ensure = (source: string, referrer: string): ChannelRow => {
    const key = `${source}||${referrer}`;
    let row = channels.get(key);
    if (!row) {
      row = {
        key,
        source,
        referrer,
        visitors: 0,
        signups: 0,
        checkouts: 0,
        orders: 0,
        usdMinor: 0,
        inrMinor: 0,
      };
      channels.set(key, row);
    }
    return row;
  };

  for (const r of channelEventsRaw) {
    const c = ensure(r.source, r.referrer);
    c.visitors += r.visitors;
    c.checkouts += r.checkouts;
  }
  for (const r of channelSignupsRaw) {
    const c = ensure(r.source, r.referrer);
    c.signups += r.signups;
  }
  for (const r of channelOrdersRaw) {
    const c = ensure(r.source, r.referrer);
    c.orders += r.orders;
    c.usdMinor += Number(r.usd_minor);
    c.inrMinor += Number(r.inr_minor);
  }

  const channelList = Array.from(channels.values()).sort(
    (a, b) => b.orders - a.orders || b.signups - a.signups || b.visitors - a.visitors
  );

  return (
    <AdminShell
      adminEmail={admin.email}
      uiBasePath={uiBase}
      apiBasePath={apiBase}
      activeTab="funnel"
      title="Funnel & Acquisition"
      subtitle="Anonymous consented session funnel and first-touch channel attribution (USD and INR kept separate)."
    >
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Consented Visitors</p>
          <p className="mt-2 text-2xl font-semibold text-white sm:text-3xl">{visitors}</p>
          <p className="mt-1 text-[11px] text-neutral-500">
            Distinct anon sessions
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Free-Pack Signups</p>
          <p className="mt-2 text-2xl font-semibold text-white sm:text-3xl">
            {signupsDisplay}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">
            Visitor → Signup: {pct(signupsDisplay, visitors)}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Checkout Starts</p>
          <p className="mt-2 text-2xl font-semibold text-white sm:text-3xl">{checkouts}</p>
          <p className="mt-1 text-[11px] text-neutral-500">
            Visitor → Checkout: {pct(checkouts, visitors)}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Verified Purchases</p>
          <p className="mt-2 text-2xl font-semibold text-[#FF7038] sm:text-3xl">
            {purchases}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">
            Checkout → Paid: {pct(purchases, checkouts)}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
        <h2 className="mb-4 text-sm font-semibold text-white">
          Conversion Funnel
        </h2>
        <FunnelBarChart data={funnelChartData} />
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
        <h2 className="text-sm font-semibold text-white">
          Acquisition Channels (utm_source / referrer)
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-neutral-400">
              <tr>
                <th className="py-2.5 pr-4">utm_source</th>
                <th className="py-2.5 pr-4">Referrer</th>
                <th className="py-2.5 pr-4 text-right">Visitors</th>
                <th className="py-2.5 pr-4 text-right">Signups</th>
                <th className="py-2.5 pr-4 text-right">Checkouts</th>
                <th className="py-2.5 pr-4 text-right">Paid Orders</th>
                <th className="py-2.5 pr-4 text-right">USD Rev</th>
                <th className="py-2.5 text-right">INR Rev</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {channelList.map((row) => (
                <tr key={row.key} className="text-neutral-200">
                  <td className="py-2.5 pr-4 font-medium">{row.source}</td>
                  <td className="py-2.5 pr-4 text-neutral-400">
                    {row.referrer}
                  </td>
                  <td className="py-2.5 pr-4 text-right">{row.visitors}</td>
                  <td className="py-2.5 pr-4 text-right">{row.signups}</td>
                  <td className="py-2.5 pr-4 text-right">{row.checkouts}</td>
                  <td className="py-2.5 pr-4 text-right font-medium text-[#FF7038]">
                    {row.orders}
                  </td>
                  <td className="py-2.5 pr-4 text-right">
                    {formatCurrencyAmount(row.usdMinor, "USD")}
                  </td>
                  <td className="py-2.5 text-right">
                    {formatCurrencyAmount(row.inrMinor, "INR")}
                  </td>
                </tr>
              ))}
              {channelList.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-neutral-500">
                    No attribution data recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AdminShell>
  );
}
