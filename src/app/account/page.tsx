import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Download, Heart, Receipt, ShieldCheck } from "lucide-react";
import { Footer } from "@/components/Footer";
import { LogoutButton } from "@/components/LogoutButton";
import { MarketingPreferenceToggle } from "@/components/MarketingPreferenceToggle";
import { Navbar } from "@/components/Navbar";
import { PillButton } from "@/components/PillButton";
import { getCurrentUser } from "@/lib/auth/session";
import { DEVICE_LABELS } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { formatCurrencyAmount } from "@/lib/email/templates";
import { fromPrismaProvider } from "@/lib/payments";
import { buildPageMetadata } from "@/lib/seo";
import { getStorageDriver } from "@/lib/storage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Account & Orders",
  description: "Your CitrusLabs membership status, orders, favourites, and downloads.",
  path: "/account",
  robotsMode: "noindex-nofollow",
});

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/account");
  }

  const storage = getStorageDriver();

  const [orders, downloads, favourites] = await Promise.all([
    prisma.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.download.findMany({
      where: { userId: user.id },
      orderBy: { timestamp: "desc" },
      take: 40,
      include: {
        file: {
          include: {
            wallpaper: {
              select: { title: true, slug: true },
            },
          },
        },
      },
    }),
    prisma.favourite.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
        wallpaper: {
          select: {
            id: true,
            title: true,
            slug: true,
            thumbnailKey: true,
            dominantHex: true,
          },
        },
      },
    }),
  ]);

  const tierDisplay =
    user.tier === "PRO"
      ? "Pro Vault"
      : user.tier === "STARTER"
      ? "Starter"
      : "Free Sample";

  return (
    <main className="min-h-screen bg-[#0B0B0B] text-white">
      <Navbar />

      <section className="mx-auto max-w-6xl space-y-8 px-6 pb-16 pt-6 lg:max-w-[1800px] lg:px-12 xl:px-16">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[26px] border border-white/[0.08] bg-[#141414] p-7">
          <div>
            <p className="text-xs font-medium text-[#FF5A1F]">Member Account</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] text-white">
              {user.email}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF5416]/40 bg-[#FF5416]/15 px-3 py-1 font-medium text-[#FF885C]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Current Tier: {tierDisplay}
              </span>
              <Link href="/vault" className="text-neutral-300 hover:text-white underline underline-offset-4">
                Open Member Vault →
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {user.tier !== "PRO" && (
              <PillButton href="/checkout?tier=PRO" variant="orange">
                Upgrade to Pro Vault
              </PillButton>
            )}
            <LogoutButton />
          </div>
        </div>

        <MarketingPreferenceToggle initialOptIn={user.marketingOptIn} />

        {/* Purchase History */}
        <div className="rounded-[26px] border border-white/[0.08] bg-[#141414] p-6 sm:p-7">
          <div className="flex items-center gap-2 text-base font-semibold text-white">
            <Receipt className="h-4 w-4 text-[#FF5416]" />
            <h2>Purchase History</h2>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-neutral-400">
                <tr>
                  <th className="py-3 pr-4">Order ID</th>
                  <th className="py-3 pr-4">Tier</th>
                  <th className="py-3 pr-4">Method</th>
                  <th className="py-3 pr-4">Amount</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {orders.map((o) => (
                  <tr key={o.id} className="text-neutral-200">
                    <td className="py-3 pr-4 font-mono text-[11px]">{o.id}</td>
                    <td className="py-3 pr-4">{o.tier}</td>
                    <td className="py-3 pr-4 uppercase">
                      {fromPrismaProvider(o.provider)}
                    </td>
                    <td className="py-3 pr-4 font-medium">
                      {formatCurrencyAmount(o.amount, o.currency)} {o.currency}
                    </td>
                    <td className="py-3 pr-4 uppercase">{o.status}</td>
                    <td className="py-3 text-neutral-400">
                      {o.createdAt.toISOString().slice(0, 10)}
                    </td>
                  </tr>
                ))}
                {orders.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-neutral-500">
                      No purchases yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Favourites */}
        <div className="rounded-[26px] border border-white/[0.08] bg-[#141414] p-6 sm:p-7">
          <div className="flex items-center gap-2 text-base font-semibold text-white">
            <Heart className="h-4 w-4 text-[#FF5416]" />
            <h2>Saved Favourites ({favourites.length})</h2>
          </div>

          {favourites.length === 0 ? (
            <p className="mt-4 text-xs text-neutral-500">
              No favourites saved yet. Click the heart icon on any wallpaper in
              the Vault.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {favourites.map(({ wallpaper }) => (
                <Link
                  key={wallpaper.id}
                  href={`/gallery/${wallpaper.slug}`}
                  className="group overflow-hidden rounded-2xl border border-white/10 bg-[#0B0B0B]"
                >
                  <div className="aspect-[4/3] overflow-hidden">
                    {wallpaper.thumbnailKey ? (
                      <img
                        src={storage.getPublicUrl(wallpaper.thumbnailKey)}
                        alt={wallpaper.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div
                        className="h-full w-full"
                        style={{ backgroundColor: wallpaper.dominantHex }}
                      />
                    )}
                  </div>
                  <p className="truncate p-2.5 text-xs font-medium text-neutral-200">
                    {wallpaper.title}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Download History */}
        <div className="rounded-[26px] border border-white/[0.08] bg-[#141414] p-6 sm:p-7">
          <div className="flex items-center gap-2 text-base font-semibold text-white">
            <Download className="h-4 w-4 text-[#FF5416]" />
            <h2>Recent Download History</h2>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-neutral-400">
                <tr>
                  <th className="py-3 pr-4">Wallpaper</th>
                  <th className="py-3 pr-4">Size Variant</th>
                  <th className="py-3 pr-4">Delivery</th>
                  <th className="py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {downloads.map((d) => (
                  <tr key={d.id} className="text-neutral-200">
                    <td className="py-3 pr-4">
                      <Link
                        href={`/gallery/${d.file.wallpaper.slug}`}
                        className="hover:text-[#FF7038]"
                      >
                        {d.file.wallpaper.title}
                      </Link>
                    </td>
                    <td className="py-3 pr-4">
                      {DEVICE_LABELS[d.file.deviceType]} ({d.file.width}×
                      {d.file.height})
                    </td>
                    <td className="py-3 pr-4 uppercase">{d.deliveryMethod}</td>
                    <td className="py-3 text-neutral-400">
                      {d.timestamp.toISOString().slice(0, 16).replace("T", " ")}
                    </td>
                  </tr>
                ))}
                {downloads.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-neutral-500">
                      No downloads logged yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
