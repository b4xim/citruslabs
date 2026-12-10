import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminOrderActions } from "@/components/admin/AdminOrderActions";
import { AdminShell } from "@/components/admin/AdminShell";
import { AdminUserEntitlementActions } from "@/components/admin/AdminUserEntitlementActions";
import { requireVerifiedAdminPage } from "@/lib/admin/auth";
import { getAdminApiBasePath, getAdminUiBasePath } from "@/lib/admin/gate";
import { resolveHighestActiveTier } from "@/lib/auth/entitlements";
import { DEVICE_LABELS } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { formatCurrencyAmount } from "@/lib/email/templates";
import { fromPrismaProvider } from "@/lib/payments";

export const dynamic = "force-dynamic";

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const admin = await requireVerifiedAdminPage();
  const uiBase = getAdminUiBasePath();
  const apiBase = getAdminApiBasePath();
  const { id } = await params;

  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      entitlements: { orderBy: { grantedAt: "desc" } },
      orders: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          provider: true,
          providerOrderId: true,
          providerPaymentId: true,
          tier: true,
          amount: true,
          currency: true,
          status: true,
          createdAt: true,
          paidAt: true,
        },
      },
      downloads: {
        orderBy: { timestamp: "desc" },
        take: 50,
        include: {
          file: {
            include: {
              wallpaper: { select: { title: true, slug: true } },
            },
          },
        },
      },
    },
  });

  if (!user) {
    notFound();
  }

  const tier = resolveHighestActiveTier(user.entitlements);

  return (
    <AdminShell
      adminEmail={admin.email}
      uiBasePath={uiBase}
      apiBasePath={apiBase}
      activeTab="users"
      title={user.email}
      subtitle={`Active tier: ${tier} · Joined ${user.createdAt.toISOString().slice(0, 10)}`}
    >
      <Link
        href={`${uiBase}/users`}
        className="inline-block text-xs text-[#FF7038] hover:underline"
      >
        ← Back to Users
      </Link>

      {/* Entitlements */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-sm font-semibold text-white">Entitlements</h2>
          <AdminUserEntitlementActions
            userId={user.id}
            userEmail={user.email}
            apiBasePath={apiBase}
          />
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-neutral-400">
              <tr>
                <th className="py-2 pr-4">Tier</th>
                <th className="py-2 pr-4">Granted</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">Flag Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {user.entitlements.map((e) => (
                <tr key={e.id} className="text-neutral-200">
                  <td className="py-2.5 pr-4 font-medium">{e.tier}</td>
                  <td className="py-2.5 pr-4 text-neutral-400">
                    {e.grantedAt.toISOString().slice(0, 16).replace("T", " ")}
                  </td>
                  <td className="py-2.5 pr-4">
                    {e.revokedAt
                      ? `Revoked (${e.revokedAt.toISOString().slice(0, 10)})`
                      : e.flaggedForReview
                      ? "Flagged for Review"
                      : "Active"}
                  </td>
                  <td className="py-2.5 text-neutral-400">
                    {e.flagReason ?? "—"}
                  </td>
                </tr>
              ))}
              {user.entitlements.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-4 text-neutral-500">
                    No paid entitlements.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Orders */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
        <h2 className="text-sm font-semibold text-white">Orders</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-neutral-400">
              <tr>
                <th className="py-2 pr-4">Provider</th>
                <th className="py-2 pr-4">Provider ID</th>
                <th className="py-2 pr-4">Tier</th>
                <th className="py-2 pr-4">Amount</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {user.orders.map((o) => (
                <tr key={o.id} className="text-neutral-200">
                  <td className="py-2.5 pr-4 uppercase">
                    {fromPrismaProvider(o.provider)}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-[11px] text-neutral-400">
                    {o.providerPaymentId ?? o.providerOrderId ?? o.id}
                  </td>
                  <td className="py-2.5 pr-4">{o.tier}</td>
                  <td className="py-2.5 pr-4">
                    {formatCurrencyAmount(o.amount, o.currency)} {o.currency}
                  </td>
                  <td className="py-2.5 pr-4 uppercase">{o.status}</td>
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
              {user.orders.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-4 text-neutral-500">
                    No orders.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Download History */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
        <h2 className="text-sm font-semibold text-white">
          Recent Downloads ({user.downloads.length})
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-neutral-400">
              <tr>
                <th className="py-2 pr-4">Wallpaper</th>
                <th className="py-2 pr-4">Variant</th>
                <th className="py-2 pr-4">Delivery</th>
                <th className="py-2 pr-4">IP</th>
                <th className="py-2">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {user.downloads.map((d) => (
                <tr key={d.id} className="text-neutral-200">
                  <td className="py-2.5 pr-4">{d.file.wallpaper.title}</td>
                  <td className="py-2.5 pr-4">
                    {DEVICE_LABELS[d.file.deviceType]}
                  </td>
                  <td className="py-2.5 pr-4 uppercase">{d.deliveryMethod}</td>
                  <td className="py-2.5 pr-4 font-mono text-[11px] text-neutral-400">
                    {d.ip}
                  </td>
                  <td className="py-2.5 text-neutral-400">
                    {d.timestamp.toISOString().slice(0, 16).replace("T", " ")}
                  </td>
                </tr>
              ))}
              {user.downloads.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-4 text-neutral-500">
                    No downloads recorded.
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
