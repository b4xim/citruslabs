import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminLogoutButton } from "@/components/admin/AdminLogoutButton";
import { getCurrentAdminSession } from "@/lib/admin/auth";
import {
  getAdminApiBasePath,
  getAdminUiBasePath,
  isRequestOnAdminHost,
} from "@/lib/admin/gate";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const reqHeaders = await headers();
  const host = reqHeaders.get("x-forwarded-host") ?? reqHeaders.get("host");
  if (!isRequestOnAdminHost(host, process.env.ADMIN_HOST)) {
    notFound();
  }

  const uiBase = getAdminUiBasePath();
  const apiBase = getAdminApiBasePath();
  const session = await getCurrentAdminSession();

  if (!session) {
    redirect(`${uiBase}/login`);
  }
  if (!session.totpVerified) {
    redirect(`${uiBase}/totp`);
  }

  const recentAudit = await prisma.adminAuditLog.findMany({
    orderBy: { timestamp: "desc" },
    take: 25,
  });

  return (
    <main className="min-h-screen bg-[#0B0B0B] px-6 py-10 text-white">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <p className="text-xs font-medium text-[#FF5A1F]">
              CitrusLabs Private Operations
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">
              Admin Security &amp; Audit Console
            </h1>
            <p className="mt-1 text-xs text-neutral-400">
              Verified TOTP session · {session.email}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href={`${uiBase}/payments`}
              className="rounded-full border border-white/15 bg-[#151515] px-4 py-1.5 text-xs font-medium text-neutral-200 hover:border-[#FF5416]"
            >
              Orders &amp; Webhooks
            </Link>
            <AdminLogoutButton apiBasePath={apiBase} uiBasePath={uiBase} />
          </div>
        </div>

        <section className="rounded-[24px] border border-white/[0.08] bg-[#141414] p-6">
          <h2 className="text-base font-semibold text-white">
            Recent Admin Audit Log
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-neutral-400">
                <tr>
                  <th className="py-3 pr-4">Admin</th>
                  <th className="py-3 pr-4">Action</th>
                  <th className="py-3 pr-4">Target</th>
                  <th className="py-3 pr-4">IP</th>
                  <th className="py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {recentAudit.map((row) => (
                  <tr key={row.id} className="text-neutral-200">
                    <td className="py-3 pr-4">{row.adminEmail}</td>
                    <td className="py-3 pr-4 font-mono text-[#FF7038]">
                      {row.action}
                    </td>
                    <td className="py-3 pr-4 font-mono text-[11px] text-neutral-300">
                      {row.target}
                    </td>
                    <td className="py-3 pr-4 text-neutral-400">
                      {row.ip ?? "—"}
                    </td>
                    <td className="py-3 text-neutral-400">
                      {row.timestamp.toISOString().slice(0, 19).replace("T", " ")}
                    </td>
                  </tr>
                ))}
                {recentAudit.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-neutral-500">
                      No audit entries recorded yet.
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
