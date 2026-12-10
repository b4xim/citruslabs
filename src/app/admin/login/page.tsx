import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AdminLoginForm } from "@/components/admin/AdminLoginForm";
import { getCurrentAdminSession } from "@/lib/admin/auth";
import {
  getAdminApiBasePath,
  getAdminUiBasePath,
  isRequestOnAdminHost,
} from "@/lib/admin/gate";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const reqHeaders = await headers();
  const host = reqHeaders.get("x-forwarded-host") ?? reqHeaders.get("host");
  if (!isRequestOnAdminHost(host, process.env.ADMIN_HOST)) {
    notFound();
  }

  const session = await getCurrentAdminSession();
  const uiBase = getAdminUiBasePath();
  if (session?.totpVerified) {
    redirect(uiBase);
  }
  if (session && !session.totpVerified) {
    redirect(`${uiBase}/totp`);
  }

  const sp = await searchParams;
  const initialError =
    sp.error === "expired"
      ? "Link expired, already used, or account temporarily locked."
      : sp.error === "invalid"
      ? "Invalid admin sign-in link."
      : "";

  return (
    <main className="admin-pwa-root flex min-h-[100dvh] items-center justify-center bg-[#0B0B0B] px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] text-white sm:px-6">
      <div className="w-full max-w-sm rounded-[24px] border border-white/10 bg-[#141414] p-6 sm:p-7">
        <img
          src="/brand/logo-lockup.png"
          alt="CitrusLabs"
          className="mb-4 h-7 w-auto"
        />
        <p className="text-xs font-medium text-[#FF5A1F]">Admin Console</p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight">
          Private Operations Sign-In
        </h1>
        <p className="mt-2 text-xs text-neutral-400">
          Sign in with your administrator user ID and password, followed by TOTP
          two-factor verification.
        </p>

        <div className="mt-6">
          <AdminLoginForm
            apiBasePath={getAdminApiBasePath()}
            initialError={initialError}
          />
        </div>
      </div>
    </main>
  );
}
