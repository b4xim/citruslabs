import Link from "next/link";
import { AdminFilterForm } from "@/components/admin/AdminFilterForm";
import { AdminShell } from "@/components/admin/AdminShell";
import { requireVerifiedAdminPage } from "@/lib/admin/auth";
import { getAdminApiBasePath, getAdminUiBasePath } from "@/lib/admin/gate";
import { computeSuspiciousFlags } from "@/lib/admin/suspicious";
import { resolveHighestActiveTier } from "@/lib/auth/entitlements";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; marketing?: string; page?: string }>;
}) {
  const admin = await requireVerifiedAdminPage();
  const uiBase = getAdminUiBasePath();
  const apiBase = getAdminApiBasePath();
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const marketingOnly = sp.marketing === "1";
  const page = Math.max(1, Number(sp.page ?? 1) || 1);

  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const where = {
    ...(q ? { email: { contains: q, mode: "insensitive" as const } } : {}),
    ...(marketingOnly ? { marketingOptIn: true } : {}),
  };

  const [totalUsers, optedInCount, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.count({ where: { marketingOptIn: true } }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        entitlements: {
          select: { tier: true, revokedAt: true, flaggedForReview: true },
        },
        orders: {
          select: { status: true },
        },
        _count: {
          select: { downloads: true, orders: true },
        },
      },
    }),
  ]);

  const userIds = users.map((u) => u.id);
  const recentActivity =
    userIds.length > 0
      ? await prisma.$queryRaw<
          Array<{ user_id: string; downloads_24h: number; ips_24h: number }>
        >`
          SELECT
            "user_id",
            COUNT(*)::int AS downloads_24h,
            COUNT(DISTINCT "ip")::int AS ips_24h
          FROM "downloads"
          WHERE "timestamp" >= ${dayAgo}
            AND "user_id" = ANY(${userIds}::text[])
          GROUP BY "user_id"
        `
      : [];

  const activityMap = new Map(recentActivity.map((r) => [r.user_id, r]));
  const totalPages = Math.max(1, Math.ceil(totalUsers / PAGE_SIZE));

  return (
    <AdminShell
      adminEmail={admin.email}
      uiBasePath={uiBase}
      apiBasePath={apiBase}
      activeTab="users"
      title="Users & Suspicious Activity"
      subtitle="Search members by email, inspect active tier, orders, download totals, and abuse heuristics."
    >
      <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#141414] p-4">
        <AdminFilterForm
          action={`${uiBase}/users`}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search user by email..."
            className="h-10 flex-1 rounded-xl border border-white/10 bg-[#0B0B0B] px-3 text-xs text-white"
          />
          <select
            name="marketing"
            defaultValue={marketingOnly ? "1" : ""}
            className="h-10 rounded-xl border border-white/10 bg-[#0B0B0B] px-3 text-xs text-white"
          >
            <option value="">All Users</option>
            <option value="1">Promo Subscribed Only ({optedInCount})</option>
          </select>
          <button
            type="submit"
            className="h-10 rounded-xl bg-[#FF5416] px-5 text-xs font-semibold text-white hover:bg-[#FF672F]"
          >
            Search
          </button>
        </AdminFilterForm>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-xs">
          <span className="text-neutral-400">
            Promo Subscribers:{" "}
            <strong className="text-white">{optedInCount}</strong>
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`${apiBase}/users/export?scope=opted_in${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              className="rounded-xl border border-[#FF5416]/40 bg-[#FF5416]/15 px-3 py-1.5 font-medium text-[#FFB396] transition-colors hover:bg-[#FF5416]/25"
            >
              Export Subscribers CSV
            </a>
            <a
              href={`${apiBase}/users/export?scope=free_opted_in${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              className="rounded-xl border border-white/15 bg-[#0B0B0B] px-3 py-1.5 font-medium text-neutral-200 transition-colors hover:border-white/30 hover:text-white"
            >
              Free Subscribers CSV
            </a>
            <a
              href={`${apiBase}/users/export?scope=all${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              className="rounded-xl border border-white/15 bg-[#0B0B0B] px-3 py-1.5 font-medium text-neutral-400 transition-colors hover:border-white/30 hover:text-white"
            >
              All Users CSV
            </a>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
        {/* Mobile user cards */}
        <div className="space-y-3 md:hidden">
          {users.map((u) => {
            const tier = resolveHighestActiveTier(u.entitlements);
            const act = activityMap.get(u.id);
            const flags = computeSuspiciousFlags({
              downloads24h: act?.downloads_24h ?? 0,
              distinctIps24h: act?.ips_24h ?? 0,
              hasFlaggedEntitlement: u.entitlements.some(
                (e) => e.flaggedForReview
              ),
              hasDispute: u.orders.some((o) => o.status === "DISPUTED"),
            });

            return (
              <div
                key={u.id}
                className="rounded-2xl border border-white/[0.08] bg-[#0B0B0B] p-3.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 break-all font-medium text-white">
                    {u.email}
                  </p>
                  <span className="shrink-0 rounded-full border border-white/15 bg-[#161616] px-2.5 py-0.5 text-[10px] font-semibold text-neutral-200">
                    {tier}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-neutral-400">
                  <span>{u._count.orders} orders</span>
                  <span>
                    {act?.downloads_24h ?? 0} / {u._count.downloads} dl (24h/tot)
                  </span>
                  <span
                    className={
                      u.marketingOptIn ? "text-emerald-400" : "text-neutral-500"
                    }
                  >
                    {u.marketingOptIn ? "Promo Opt-In" : "No Promo"}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                  <div>
                    {flags.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {flags.map((f) => (
                          <span
                            key={f}
                            className="rounded-full border border-red-500/35 bg-red-500/15 px-2 py-0.5 text-[10px] text-red-300"
                          >
                            {f}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[11px] text-neutral-500">Clean</span>
                    )}
                  </div>
                  <Link
                    href={`${uiBase}/users/${u.id}`}
                    className="inline-flex min-h-[34px] items-center rounded-full border border-[#FF5416]/40 bg-[#FF5416]/10 px-3 text-xs font-medium text-[#FF7038] hover:bg-[#FF5416]/20"
                  >
                    Details →
                  </Link>
                </div>
              </div>
            );
          })}
          {users.length === 0 && (
            <p className="py-6 text-center text-xs text-neutral-500">
              No matching users.
            </p>
          )}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-neutral-400">
              <tr>
                <th className="py-2.5 pr-4">Email</th>
                <th className="py-2.5 pr-4">Tier</th>
                <th className="py-2.5 pr-4">Promo Email</th>
                <th className="py-2.5 pr-4 text-right">Orders</th>
                <th className="py-2.5 pr-4 text-right">Downloads (24h / Total)</th>
                <th className="py-2.5 pr-4">Flags</th>
                <th className="py-2.5">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {users.map((u) => {
                const tier = resolveHighestActiveTier(u.entitlements);
                const act = activityMap.get(u.id);
                const flags = computeSuspiciousFlags({
                  downloads24h: act?.downloads_24h ?? 0,
                  distinctIps24h: act?.ips_24h ?? 0,
                  hasFlaggedEntitlement: u.entitlements.some(
                    (e) => e.flaggedForReview
                  ),
                  hasDispute: u.orders.some((o) => o.status === "DISPUTED"),
                });

                return (
                  <tr key={u.id} className="text-neutral-200">
                    <td className="py-2.5 pr-4 font-medium">{u.email}</td>
                    <td className="py-2.5 pr-4">{tier}</td>
                    <td className="py-2.5 pr-4">
                      {u.marketingOptIn ? (
                        <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                          Subscribed
                        </span>
                      ) : (
                        <span className="text-neutral-500">No</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-right">{u._count.orders}</td>
                    <td className="py-2.5 pr-4 text-right">
                      {act?.downloads_24h ?? 0} / {u._count.downloads}
                    </td>
                    <td className="py-2.5 pr-4">
                      {flags.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {flags.map((f) => (
                            <span
                              key={f}
                              className="rounded-full border border-red-500/35 bg-red-500/15 px-2 py-0.5 text-[10px] text-red-300"
                            >
                              {f}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-neutral-500">Clean</span>
                      )}
                    </td>
                    <td className="py-2.5">
                      <Link
                        href={`${uiBase}/users/${u.id}`}
                        className="font-medium text-[#FF7038] hover:underline"
                      >
                        Details →
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {users.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-neutral-500">
                    No matching users.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex items-center justify-between text-xs text-neutral-400">
          <span>
            Page {page} of {totalPages} ({totalUsers} users)
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link
                href={`${uiBase}/users?q=${encodeURIComponent(q)}&marketing=${marketingOnly ? "1" : ""}&page=${page - 1}`}
                className="rounded-full border border-white/10 px-3 py-1 hover:text-white"
              >
                Previous
              </Link>
            )}
            {page < totalPages && (
              <Link
                href={`${uiBase}/users?q=${encodeURIComponent(q)}&marketing=${marketingOnly ? "1" : ""}&page=${page + 1}`}
                className="rounded-full border border-white/10 px-3 py-1 hover:text-white"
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
