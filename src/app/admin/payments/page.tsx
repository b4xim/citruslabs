import Link from "next/link";
import { requireVerifiedAdminPage } from "@/lib/admin/auth";
import { getAdminApiBasePath, getAdminUiBasePath } from "@/lib/admin/gate";
import { WebhookReplayButton } from "@/components/WebhookReplayButton";
import { prisma } from "@/lib/db";
import { formatCurrencyAmount } from "@/lib/email/templates";
import { fromPrismaProvider } from "@/lib/payments";

export const dynamic = "force-dynamic";

export default async function AdminPaymentsPage() {
  const admin = await requireVerifiedAdminPage();
  const apiBasePath = getAdminApiBasePath();
  const uiBasePath = getAdminUiBasePath();

  const [orders, webhookEvents] = await Promise.all([
    prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        provider: true,
        providerOrderId: true,
        providerPaymentId: true,
        status: true,
        tier: true,
        amount: true,
        currency: true,
        customerEmail: true,
        createdAt: true,
        paidAt: true,
      },
    }),
    prisma.webhookEvent.findMany({
      orderBy: { receivedAt: "desc" },
      take: 100,
      select: {
        id: true,
        provider: true,
        eventId: true,
        eventType: true,
        status: true,
        error: true,
        receivedAt: true,
        processedAt: true,
      },
    }),
  ]);

  return (
    <main className="min-h-screen bg-[#0B0B0B] px-6 py-10 text-white">
      <div className="mx-auto max-w-6xl space-y-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <Link
              href={uiBasePath}
              className="text-xs font-medium text-[#FF5A1F] hover:underline"
            >
              ← Admin Console ({admin.email})
            </Link>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">
              Orders &amp; Webhook Replay
            </h1>
          </div>
          <span className="rounded-full border border-white/10 bg-[#151515] px-4 py-1.5 text-xs text-neutral-300">
            {orders.length} orders · {webhookEvents.length} webhooks
          </span>
        </div>

        {/* Orders Table */}
        <section className="rounded-[24px] border border-white/[0.08] bg-[#141414] p-6">
          <h2 className="text-lg font-semibold text-white">Recent Orders</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-neutral-400">
                <tr>
                  <th className="py-3 pr-4">Provider</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Tier</th>
                  <th className="py-3 pr-4">Amount</th>
                  <th className="py-3 pr-4">Customer Email</th>
                  <th className="py-3 pr-4">Provider IDs</th>
                  <th className="py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {orders.map((o) => (
                  <tr key={o.id} className="text-neutral-200">
                    <td className="py-3 pr-4 uppercase">
                      {fromPrismaProvider(o.provider)}
                    </td>
                    <td className="py-3 pr-4">
                      <span className="rounded-full border border-white/10 bg-[#0B0B0B] px-2.5 py-0.5 text-[11px] uppercase">
                        {o.status}
                      </span>
                    </td>
                    <td className="py-3 pr-4">{o.tier}</td>
                    <td className="py-3 pr-4 font-medium">
                      {formatCurrencyAmount(o.amount, o.currency)} {o.currency}
                    </td>
                    <td className="py-3 pr-4">{o.customerEmail}</td>
                    <td className="py-3 pr-4 font-mono text-[11px] text-neutral-400">
                      {o.providerPaymentId ?? o.providerOrderId ?? o.id}
                    </td>
                    <td className="py-3 text-neutral-400">
                      {o.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                    </td>
                  </tr>
                ))}
                {orders.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-neutral-500">
                      No orders recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Webhook Events Table */}
        <section className="rounded-[24px] border border-white/[0.08] bg-[#141414] p-6">
          <h2 className="text-lg font-semibold text-white">Webhook Events</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-neutral-400">
                <tr>
                  <th className="py-3 pr-4">Provider</th>
                  <th className="py-3 pr-4">Event</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Error</th>
                  <th className="py-3 pr-4">Received</th>
                  <th className="py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {webhookEvents.map((w) => (
                  <tr key={w.id} className="text-neutral-200">
                    <td className="py-3 pr-4 uppercase">
                      {fromPrismaProvider(w.provider)}
                    </td>
                    <td className="py-3 pr-4">
                      <div>{w.eventType}</div>
                      <div className="font-mono text-[10px] text-neutral-500">
                        {w.eventId}
                      </div>
                    </td>
                    <td className="py-3 pr-4 uppercase">{w.status}</td>
                    <td className="max-w-xs py-3 pr-4 text-red-400">
                      {w.error ?? "—"}
                    </td>
                    <td className="py-3 pr-4 text-neutral-400">
                      {w.receivedAt.toISOString().slice(0, 16).replace("T", " ")}
                    </td>
                    <td className="py-3">
                      {w.status === "FAILED" ? (
                        <WebhookReplayButton
                          webhookEventId={w.id}
                          apiBasePath={apiBasePath}
                        />
                      ) : (
                        <span className="text-neutral-500">—</span>
                      )}
                    </td>
                  </tr>
                ))}
                {webhookEvents.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-neutral-500">
                      No webhook events received yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
