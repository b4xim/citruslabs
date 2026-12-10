import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AdminTotpForm } from "@/components/admin/AdminTotpForm";
import { getCurrentAdminSession } from "@/lib/admin/auth";
import {
  getAdminApiBasePath,
  getAdminUiBasePath,
  isRequestOnAdminHost,
} from "@/lib/admin/gate";

export const dynamic = "force-dynamic";

export default async function AdminTotpPage() {
  const reqHeaders = await headers();
  const host = reqHeaders.get("x-forwarded-host") ?? reqHeaders.get("host");
  if (!isRequestOnAdminHost(host, process.env.ADMIN_HOST)) {
    notFound();
  }

  const uiBase = getAdminUiBasePath();
  const session = await getCurrentAdminSession();
  if (!session) {
    redirect(`${uiBase}/login`);
  }
  if (session.totpVerified) {
    redirect(uiBase);
  }

  return (
    <main className="admin-pwa-root flex min-h-[100dvh] items-center justify-center bg-[#0B0B0B] px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] text-white sm:px-6">
      <div className="w-full max-w-sm rounded-[24px] border border-white/10 bg-[#141414] p-6 sm:p-7">
        <img
          src="/brand/logo-lockup.png"
          alt="CitrusLabs"
          className="mb-4 h-7 w-auto"
        />
        <p className="text-xs font-medium text-[#FF5A1F]">Step 2 · 2FA</p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight">
          Authenticator Verification
        </h1>

        <div className="mt-5">
          <AdminTotpForm
            apiBasePath={getAdminApiBasePath()}
            uiBasePath={uiBase}
            totpEnabled={session.totpEnabled}
            email={session.email}
          />
        </div>
      </div>
    </main>
  );
}
