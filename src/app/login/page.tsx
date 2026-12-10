import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Footer } from "@/components/Footer";
import { LoginForm } from "@/components/LoginForm";
import { Navbar } from "@/components/Navbar";
import { getCurrentUser, sanitizeNextRedirect } from "@/lib/auth/session";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Sign In or Register",
  description: "Sign in or create a free CitrusLabs account.",
  path: "/login",
  robotsMode: "noindex-nofollow",
});

const ERROR_MESSAGES: Record<string, string> = {
  google_not_configured:
    "Google sign-in is not configured yet (set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env). You can sign in or register with email below.",
  google_denied: "Google sign-in was cancelled.",
  google_state: "Google sign-in session expired. Please try again.",
  google_unverified: "Your Google account email must be verified to sign in.",
  google_failed: "Google sign-in failed. Please try again or use email.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; mode?: string }>;
}) {
  const user = await getCurrentUser();
  const sp = await searchParams;
  const safeNext = sanitizeNextRedirect(sp.next, "/vault");

  if (user) {
    redirect(safeNext);
  }

  const initialError = sp.error ? ERROR_MESSAGES[sp.error] ?? "" : "";
  const initialMode = sp.mode === "register" ? "register" : "login";

  return (
    <main className="min-h-screen bg-[#0B0B0B] text-white">
      <Navbar />

      <section className="mx-auto max-w-md px-6 pb-20 pt-10">
        <div className="rounded-[28px] border border-white/[0.08] bg-[#141414] p-7 sm:p-9">
          <img
            src="/brand/logo-mark.png"
            alt="CitrusLabs mark"
            className="mb-4 h-9 w-auto"
          />
          <p className="text-xs font-medium text-[#FF5A1F]">
            CitrusLabs Account
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-white">
            Sign in or Register
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-neutral-400">
            Create a free account or sign in with Google or email. Already
            purchased? Register or sign in with your checkout email to unlock
            your downloads.
          </p>

          <div className="mt-6">
            <LoginForm
              nextPath={safeNext}
              initialError={initialError}
              initialMode={initialMode}
            />
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
