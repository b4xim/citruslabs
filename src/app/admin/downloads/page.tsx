import Link from "next/link";
import { DownloadsAreaChart } from "@/components/admin/AdminCharts";
import { AdminShell } from "@/components/admin/AdminShell";
import { requireVerifiedAdminPage } from "@/lib/admin/auth";
import { getAdminApiBasePath, getAdminUiBasePath } from "@/lib/admin/gate";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminDownloadsPage() {
  const admin = await requireVerifiedAdminPage();
  const uiBase = getAdminUiBasePath();
  const apiBase = getAdminApiBasePath();

  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [
    dailyRows,
    topWallpapers,
    byCategory,
    byColor,
    byDevice,
    byTier,
    userOutliers,
    rateLimitHits,
  ] = await Promise.all([
    prisma.$queryRaw<
      Array<{ day: Date; downloads: number; unique_users: number }>
    >`
      SELECT
        DATE_TRUNC('day', "timestamp") AS day,
        COUNT(*)::int AS downloads,
        COUNT(DISTINCT "user_id")::int AS unique_users
      FROM "downloads"
      GROUP BY 1
      ORDER BY 1 ASC
      LIMIT 45
    `,
    prisma.$queryRaw<
      Array<{ title: string; slug: string; category_name: string; download_count: number }>
    >`
      SELECT w."title", w."slug", c."name" AS category_name, COUNT(*)::int AS download_count
      FROM "downloads" d
      JOIN "wallpaper_files" wf ON wf."id" = d."file_id"
      JOIN "wallpapers" w ON w."id" = wf."wallpaper_id"
      JOIN "categories" c ON c."id" = w."category_id"
      GROUP BY w."id", c."name"
      ORDER BY download_count DESC
      LIMIT 15
    `,
    prisma.$queryRaw<Array<{ label: string; count: number }>>`
      SELECT c."name" AS label, COUNT(*)::int AS count
      FROM "downloads" d
      JOIN "wallpaper_files" wf ON wf."id" = d."file_id"
      JOIN "wallpapers" w ON w."id" = wf."wallpaper_id"
      JOIN "categories" c ON c."id" = w."category_id"
      GROUP BY c."name"
      ORDER BY count DESC
    `,
    prisma.$queryRaw<Array<{ label: string; count: number }>>`
      SELECT w."color_family"::text AS label, COUNT(*)::int AS count
      FROM "downloads" d
      JOIN "wallpaper_files" wf ON wf."id" = d."file_id"
      JOIN "wallpapers" w ON w."id" = wf."wallpaper_id"
      GROUP BY w."color_family"
      ORDER BY count DESC
    `,
    prisma.$queryRaw<Array<{ label: string; count: number }>>`
      SELECT wf."device_type"::text AS label, COUNT(*)::int AS count
      FROM "downloads" d
      JOIN "wallpaper_files" wf ON wf."id" = d."file_id"
      GROUP BY wf."device_type"
      ORDER BY count DESC
    `,
    prisma.$queryRaw<Array<{ label: string; count: number }>>`
      SELECT w."tier_required"::text AS label, COUNT(*)::int AS count
      FROM "downloads" d
      JOIN "wallpaper_files" wf ON wf."id" = d."file_id"
      JOIN "wallpapers" w ON w."id" = wf."wallpaper_id"
      GROUP BY w."tier_required"
      ORDER BY count DESC
    `,
    prisma.$queryRaw<
      Array<{ email: string; total_downloads: number; last_24h: number }>
    >`
      SELECT
        u."email",
        COUNT(*)::int AS total_downloads,
        SUM(CASE WHEN d."timestamp" >= ${twentyFourHoursAgo} THEN 1 ELSE 0 END)::int AS last_24h
      FROM "downloads" d
      JOIN "users" u ON u."id" = d."user_id"
      GROUP BY u."id", u."email"
      ORDER BY last_24h DESC, total_downloads DESC
      LIMIT 15
    `,
    prisma.rateLimitHit.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  const chartData = dailyRows.map((r) => ({
    day: new Date(r.day).toISOString().slice(0, 10),
    downloads: Number(r.downloads),
    uniqueUsers: Number(r.unique_users),
  }));

  return (
    <AdminShell
      adminEmail={admin.email}
      uiBasePath={uiBase}
      apiBasePath={apiBase}
      activeTab="downloads"
      title="Downloads & Abuse Outliers"
      subtitle="SQL-aggregated download velocity, top artworks, taxonomy splits, per-user outliers, and rate-limit hits."
    >
      <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">
            Downloads Over Time
          </h2>
          <Link
            href="#rate-limits"
            className="text-xs text-[#FF7038] hover:underline"
          >
            Jump to Rate-Limit Hits ({rateLimitHits.length}) →
          </Link>
        </div>
        <DownloadsAreaChart data={chartData} />
      </div>

      {/* 4 Breakdown Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[
          { title: "By Category", rows: byCategory },
          { title: "By Colour Family", rows: byColor },
          { title: "By Device Type", rows: byDevice },
          { title: "By Wallpaper Tier", rows: byTier },
        ].map((box) => (
          <div
            key={box.title}
            className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5"
          >
            <h3 className="text-xs font-semibold text-white">{box.title}</h3>
            <ul className="mt-3 space-y-2 text-xs">
              {box.rows.map((r) => (
                <li
                  key={r.label}
                  className="flex justify-between text-neutral-300"
                >
                  <span className="truncate pr-2">{r.label}</span>
                  <span className="font-medium text-white">{r.count}</span>
                </li>
              ))}
              {box.rows.length === 0 && (
                <li className="text-neutral-500">No data yet.</li>
              )}
            </ul>
          </div>
        ))}
      </div>

      {/* Top Wallpapers & Per-User Outliers */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
          <h2 className="text-sm font-semibold text-white">Top Wallpapers</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-neutral-400">
                <tr>
                  <th className="py-2 pr-4">Title</th>
                  <th className="py-2 pr-4">Category</th>
                  <th className="py-2 text-right">Downloads</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {topWallpapers.map((wp) => (
                  <tr key={wp.slug} className="text-neutral-200">
                    <td className="py-2.5 pr-4">{wp.title}</td>
                    <td className="py-2.5 pr-4 text-neutral-400">
                      {wp.category_name}
                    </td>
                    <td className="py-2.5 text-right font-medium">
                      {wp.download_count}
                    </td>
                  </tr>
                ))}
                {topWallpapers.length === 0 && (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-neutral-500">
                      No downloads yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
          <h2 className="text-sm font-semibold text-white">
            Per-User Outliers (Scraping Watch)
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-neutral-400">
                <tr>
                  <th className="py-2 pr-4">User Email</th>
                  <th className="py-2 pr-4 text-right">Last 24h</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {userOutliers.map((u) => (
                  <tr key={u.email} className="text-neutral-200">
                    <td className="break-all py-2.5 pr-4">{u.email}</td>
                    <td
                      className={`py-2.5 pr-4 text-right font-medium ${
                        u.last_24h >= 35 ? "text-[#FF5416]" : "text-white"
                      }`}
                    >
                      {u.last_24h}
                    </td>
                    <td className="py-2.5 text-right text-neutral-400">
                      {u.total_downloads}
                    </td>
                  </tr>
                ))}
                {userOutliers.length === 0 && (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-neutral-500">
                      No user download activity yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Rate-Limit Hits */}
      <section
        id="rate-limits"
        className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6"
      >
        <h2 className="text-sm font-semibold text-white">
          Recent Rate-Limit Hits
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-neutral-400">
              <tr>
                <th className="py-2 pr-4">Scope</th>
                <th className="py-2 pr-4">Actor Key</th>
                <th className="py-2 pr-4">IP</th>
                <th className="py-2">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {rateLimitHits.map((hit) => (
                <tr key={hit.id} className="text-neutral-200">
                  <td className="py-2.5 pr-4 font-mono text-[#FF7038]">
                    {hit.scope}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-[11px]">
                    {hit.actorKey}
                  </td>
                  <td className="py-2.5 pr-4 text-neutral-400">
                    {hit.ip ?? "—"}
                  </td>
                  <td className="py-2.5 text-neutral-400">
                    {hit.createdAt.toISOString().slice(0, 19).replace("T", " ")}
                  </td>
                </tr>
              ))}
              {rateLimitHits.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-neutral-500">
                    No rate-limit triggers recorded.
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
