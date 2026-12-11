import fs from "fs/promises";
import path from "path";
import Link from "next/link";
import { AdminEmailDeliveryTester } from "@/components/admin/AdminEmailDeliveryTester";
import { AdminServerStorageCard } from "@/components/admin/AdminServerStorageCard";
import { AdminShell } from "@/components/admin/AdminShell";
import { WebhookReplayButton } from "@/components/WebhookReplayButton";
import { requireVerifiedAdminPage } from "@/lib/admin/auth";
import { getAdminApiBasePath, getAdminUiBasePath } from "@/lib/admin/gate";
import { prisma } from "@/lib/db";
import { fromPrismaProvider } from "@/lib/payments";
import { getServerDiskStats } from "@/lib/storage";

export const dynamic = "force-dynamic";

async function readBackupStatus(): Promise<{
  status: string;
  timestamp?: string;
  sizeBytes?: number;
  filename?: string;
} | null> {
  const statusFile =
    process.env.BACKUP_STATUS_FILE ??
    path.resolve(
      process.env.LOCAL_STORAGE_ROOT ?? "./.storage",
      "backups/latest.json"
    );
  try {
    const raw = await fs.readFile(statusFile, "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export default async function AdminSystemHealthPage() {
  const admin = await requireVerifiedAdminPage();
  const uiBase = getAdminUiBasePath();
  const apiBase = getAdminApiBasePath();

  const [
    failedWebhooks,
    failedEmails,
    recentEmailLogs,
    rateLimitSummary,
    backupStatus,
    webhookFailureCount,
    emailFailureCount,
    testLogCount,
    diskStats,
  ] = await Promise.all([
    prisma.webhookEvent.findMany({
      where: { status: "FAILED" },
      orderBy: { receivedAt: "desc" },
      take: 30,
      select: {
        id: true,
        provider: true,
        eventId: true,
        eventType: true,
        error: true,
        receivedAt: true,
      },
    }),
    prisma.emailLog.findMany({
      where: { status: "failed" },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.emailLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.rateLimitHit.groupBy({
      by: ["scope"],
      _count: { _all: true },
    }),
    readBackupStatus(),
    prisma.webhookEvent.count({ where: { status: "FAILED" } }),
    prisma.emailLog.count({ where: { status: "failed" } }),
    prisma.emailLog.count({ where: { subject: { startsWith: "[TEST]" } } }),
    getServerDiskStats(),
  ]);

  const configuredProvider: "resend" | "smtp" | "console" =
    (process.env.EMAIL_PROVIDER ?? "smtp").toLowerCase() === "resend" &&
    Boolean(process.env.RESEND_API_KEY)
      ? "resend"
      : process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
        ? "smtp"
        : "console";
  const configuredFrom =
    process.env.EMAIL_FROM ?? "CitrusLabs <no-reply@citruslabs.co>";

  const totalRateLimits = rateLimitSummary.reduce(
    (acc, r) => acc + r._count._all,
    0
  );

  return (
    <AdminShell
      adminEmail={admin.email}
      uiBasePath={uiBase}
      apiBasePath={apiBase}
      activeTab="health"
      title="System Health"
      subtitle="Failed webhooks with replay, failed/bounced emails, error summary, rate-limit counters, and latest backup status."
    >
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Failed Webhooks</p>
          <p
            className={`mt-2 text-2xl font-semibold sm:text-3xl ${
              webhookFailureCount > 0 ? "text-[#FF5416]" : "text-white"
            }`}
          >
            {webhookFailureCount}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Failed / Bounced Emails</p>
          <p
            className={`mt-2 text-2xl font-semibold sm:text-3xl ${
              emailFailureCount > 0 ? "text-red-400" : "text-white"
            }`}
          >
            {emailFailureCount}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Total Rate-Limit Hits</p>
          <p className="mt-2 text-2xl font-semibold text-white sm:text-3xl">
            {totalRateLimits}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Latest DB Backup</p>
          <p className="mt-2 text-sm font-semibold text-white">
            {backupStatus ? backupStatus.status.toUpperCase() : "Not configured"}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">
            {backupStatus?.timestamp
              ? `${backupStatus.timestamp.slice(0, 19).replace("T", " ")} UTC`
              : "Run scripts/backup-db.sh via cron"}
          </p>
        </div>

        <AdminServerStorageCard
          disk={diskStats}
          className="col-span-2 lg:col-span-1"
        />
      </div>

      {/* Failed Webhooks */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          <h2 className="text-sm font-semibold text-white">
            Failed Webhook Events
          </h2>
          <Link
            href={`${uiBase}/payments`}
            className="text-xs text-[#FF7038] hover:underline"
          >
            View All Orders &amp; Webhooks →
          </Link>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-neutral-400">
              <tr>
                <th className="py-2.5 pr-4">Provider</th>
                <th className="py-2.5 pr-4">Event</th>
                <th className="py-2.5 pr-4">Error</th>
                <th className="py-2.5 pr-4">Received</th>
                <th className="py-2.5">Replay</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {failedWebhooks.map((w) => (
                <tr key={w.id} className="text-neutral-200">
                  <td className="py-2.5 pr-4 uppercase">
                    {fromPrismaProvider(w.provider)}
                  </td>
                  <td className="py-2.5 pr-4">
                    <div>{w.eventType}</div>
                    <div className="font-mono text-[10px] text-neutral-500">
                      {w.eventId}
                    </div>
                  </td>
                  <td className="max-w-sm py-2.5 pr-4 text-red-400">
                    {w.error ?? "Unknown error"}
                  </td>
                  <td className="py-2.5 pr-4 text-neutral-400">
                    {w.receivedAt.toISOString().slice(0, 16).replace("T", " ")}
                  </td>
                  <td className="py-2.5">
                    <WebhookReplayButton
                      webhookEventId={w.id}
                      apiBasePath={apiBase}
                    />
                  </td>
                </tr>
              ))}
              {failedWebhooks.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-neutral-500">
                    No failed webhook events.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Test Transactional Email Delivery */}
      <AdminEmailDeliveryTester
        apiBasePath={apiBase}
        adminEmail={admin.email}
        configuredProvider={configuredProvider}
        configuredFrom={configuredFrom}
        hasTestLogs={testLogCount > 0}
      />

      {/* Rate-Limit Breakdown & Failed Emails */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
          <h2 className="text-sm font-semibold text-white">
            Rate-Limit Hits by Scope
          </h2>
          <ul className="mt-4 divide-y divide-white/[0.06] text-xs">
            {rateLimitSummary.map((r) => (
              <li
                key={r.scope}
                className="flex justify-between gap-3 py-2.5 text-neutral-300"
              >
                <span className="truncate font-mono text-[#FF7038]">{r.scope}</span>
                <span className="shrink-0 font-medium text-white">{r._count._all}</span>
              </li>
            ))}
            {rateLimitSummary.length === 0 && (
              <li className="py-4 text-neutral-500">No rate-limit hits.</li>
            )}
          </ul>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
          <h2 className="text-sm font-semibold text-white">
            Failed / Bounced Emails
          </h2>
          <ul className="mt-4 divide-y divide-white/[0.06] text-xs">
            {failedEmails.map((em) => (
              <li key={em.id} className="py-2.5">
                <div className="flex justify-between text-neutral-200">
                  <span>{em.toEmail}</span>
                  <span className="text-neutral-500">
                    {em.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-red-400">
                  {em.subject}: {em.error ?? "Delivery failed"}
                </p>
              </li>
            ))}
            {failedEmails.length === 0 && (
              <li className="py-4 text-neutral-500">
                No email delivery errors logged.
              </li>
            )}
          </ul>
        </section>
      </div>

      {/* Recent Transactional Email Logs (Sent & Failed) */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
        <h2 className="text-sm font-semibold text-white">
          Recent Transactional Email Logs
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-neutral-400">
              <tr>
                <th className="py-2.5 pr-4">Recipient</th>
                <th className="py-2.5 pr-4">Subject</th>
                <th className="py-2.5 pr-4">Provider</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {recentEmailLogs.map((em) => (
                <tr key={em.id} className="text-neutral-200">
                  <td className="py-2.5 pr-4 font-medium">{em.toEmail}</td>
                  <td className="max-w-xs truncate py-2.5 pr-4 text-neutral-300">
                    {em.subject}
                  </td>
                  <td className="py-2.5 pr-4 uppercase text-neutral-400">
                    {em.provider}
                  </td>
                  <td className="py-2.5 pr-4">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase ${
                        em.status === "sent"
                          ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                          : "border-red-500/35 bg-red-500/15 text-red-300"
                      }`}
                    >
                      {em.status}
                    </span>
                  </td>
                  <td className="py-2.5 text-neutral-400">
                    {em.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                  </td>
                </tr>
              ))}
              {recentEmailLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-neutral-500">
                    No transactional emails logged yet.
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
