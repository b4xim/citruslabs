import { redirect } from "next/navigation";
import { Footer } from "@/components/Footer";
import { LoginForm } from "@/components/LoginForm";
import { Navbar } from "@/components/Navbar";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const user = await getCurrentUser();
  const sp = await searchParams;

  const safeNext =
    sp.next && sp.next.startsWith("/") && !sp.next.startsWith("//")
      ? sp.next
      : "/vault";

  if (user) {
    redirect(safeNext);
  }

  const initialError =
    sp.error === "expired_link"
      ? "That sign-in link has expired or was already used. Request a fresh one below."
      : sp.error === "invalid_link"
      ? "Invalid sign-in link. Please enter your email to request a new link."
      : "";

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
            Passwordless Sign-In
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-white">
            Sign in to CitrusLabs
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-neutral-400">
            Use the same email from checkout or your sample-pack signup. No
            password required—we&apos;ll send a single-use login link.
          </p>

          <div className="mt-6">
            <LoginForm nextPath={safeNext} initialError={initialError} />
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
