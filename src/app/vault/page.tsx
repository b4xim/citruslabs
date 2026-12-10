import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Lock, Smartphone, Unlock } from "lucide-react";
import { ColorFamily, DeviceType, Orientation } from "@prisma/client";
import { FavouriteButton } from "@/components/FavouriteButton";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { PillButton } from "@/components/PillButton";
import { VaultFilters } from "@/components/VaultFilters";
import { canAccessWallpaperTier } from "@/lib/auth/entitlements";
import { getCurrentUser } from "@/lib/auth/session";
import { getPublicCategories, getPublicWallpapers } from "@/lib/catalog";
import { prisma } from "@/lib/db";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Member Vault",
  description: "CitrusLabs members-only full-resolution wallpaper vault.",
  path: "/vault",
  robotsMode: "noindex-nofollow",
});

interface VaultPageProps {
  searchParams: Promise<{
    category?: string;
    color?: string;
    device?: string;
    orientation?: string;
    mobile?: string;
    q?: string;
    sort?: string;
    fav?: string;
  }>;
}

export default async function VaultPage({ searchParams }: VaultPageProps) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/vault");
  }

  const sp = await searchParams;
  const colorFamily =
    sp.color && sp.color in ColorFamily
      ? (sp.color as ColorFamily)
      : undefined;
  const deviceType =
    sp.device && sp.device in DeviceType
      ? (sp.device as DeviceType)
      : undefined;
  const orientation =
    sp.orientation && sp.orientation in Orientation
      ? (sp.orientation as Orientation)
      : undefined;
  const mobileOnly = sp.mobile === "1" ? true : undefined;
  const sort =
    sp.sort === "oldest" || sp.sort === "title" ? sp.sort : "newest";

  const [categories, allWallpapers, userFavs] = await Promise.all([
    getPublicCategories(),
    getPublicWallpapers({
      category: sp.category || undefined,
      colorFamily,
      deviceType,
      orientation,
      mobileOnly,
      q: sp.q?.trim() || undefined,
      sort,
    }),
    prisma.favourite.findMany({
      where: { userId: user.id },
      select: { wallpaperId: true },
    }),
  ]);

  const favSet = new Set(userFavs.map((f) => f.wallpaperId));
  const wallpapers =
    sp.fav === "1"
      ? allWallpapers.filter((wp) => favSet.has(wp.id))
      : allWallpapers;

  const tierLabel =
    user.tier === "PRO"
      ? "Pro Vault"
      : user.tier === "STARTER"
      ? "Starter"
      : "Free Sample";

  return (
    <main className="min-h-screen bg-[#0B0B0B] text-white">
      <Navbar />

      <section className="mx-auto max-w-6xl px-6 pb-10 pt-6 lg:max-w-[1800px] lg:px-12 xl:px-16">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-medium text-[#FF5A1F]">
              Members Vault · {tierLabel}
            </p>
            <h1 className="mt-2 text-4xl font-semibold tracking-[-0.03em] text-white sm:text-5xl">
              Your CitrusLabs Vault
            </h1>
            <p className="mt-2 text-sm text-neutral-400">
              Signed in as <span className="text-neutral-200">{user.email}</span>.
              Pick any artwork to download full-resolution files directly to
              your devices.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/account"
              className="rounded-full border border-white/15 bg-[#151515] px-4 py-2 text-xs font-medium text-neutral-200 hover:border-[#FF5416]"
            >
              Account &amp; History
            </Link>
            {user.tier !== "PRO" && (
              <PillButton href="/checkout?tier=PRO" variant="orange">
                Upgrade to Pro Vault
              </PillButton>
            )}
          </div>
        </div>

        <div className="mt-8">
          <Suspense fallback={null}>
            <VaultFilters categories={categories} />
          </Suspense>
        </div>

        {wallpapers.length === 0 ? (
          <div className="mt-10 rounded-[24px] border border-white/[0.08] bg-[#141414] p-12 text-center">
            <p className="text-base font-medium text-white">
              No wallpapers match your filters.
            </p>
            <div className="mt-5 flex justify-center">
              <PillButton href="/vault" variant="white">
                Reset Vault Filters
              </PillButton>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {wallpapers.map((wp) => {
              const unlocked = canAccessWallpaperTier({
                userTier: user.tier,
                requiredTier: wp.tierRequired,
              });
              const hasCustomMobile = Boolean(
                wp.mobileThumbnailUrl || wp.mobilePreviewUrl
              );
              const preferMobile = Boolean(
                mobileOnly ||
                  deviceType === "PHONE_9_16" ||
                  deviceType === "LOCK_SCREEN"
              );
              const imgSrc = preferMobile
                ? (wp.mobileThumbnailUrl ??
                  wp.mobilePreviewUrl ??
                  wp.thumbnailUrl ??
                  wp.previewUrl)
                : (wp.thumbnailUrl ?? wp.previewUrl);
              const detailHref =
                preferMobile && hasCustomMobile
                  ? `/gallery/${wp.slug}?view=mobile`
                  : `/gallery/${wp.slug}`;

              return (
                <div
                  key={wp.id}
                  className="group flex flex-col overflow-hidden rounded-[22px] border border-white/[0.08] bg-[#151515] transition-all duration-300 hover:-translate-y-1 hover:border-white/20"
                >
                  <Link
                    href={detailHref}
                    className={`relative w-full overflow-hidden bg-[#101010] ${
                      preferMobile ? "aspect-[9/16]" : "aspect-[4/3]"
                    }`}
                  >
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={wp.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div
                        className="h-full w-full"
                        style={{
                          background: `linear-gradient(135deg, #161616 0%, ${wp.dominantHex} 60%, #0b0b0b 100%)`,
                        }}
                      />
                    )}

                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />

                    <div className="absolute left-3.5 right-3.5 top-3.5 flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md ${
                          unlocked
                            ? "border-emerald-500/35 bg-emerald-500/20 text-emerald-200"
                            : "border-white/15 bg-black/70 text-neutral-300"
                        }`}
                      >
                        {unlocked ? (
                          <Unlock className="h-3 w-3" />
                        ) : (
                          <Lock className="h-3 w-3" />
                        )}
                        {unlocked
                          ? "Unlocked"
                          : wp.tierRequired === "PRO"
                          ? "Pro Required"
                          : "Starter Required"}
                      </span>
                      {(wp.mobileOnly || hasCustomMobile) && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/70 px-2 py-1 text-[11px] font-medium text-neutral-200 backdrop-blur-md">
                          <Smartphone className="h-3 w-3 text-[#FF7038]" />
                          Mobile
                        </span>
                      )}

                      <FavouriteButton
                        wallpaperId={wp.id}
                        initialFavourited={favSet.has(wp.id)}
                      />
                    </div>

                    <div className="absolute bottom-3.5 left-3.5 right-3.5 flex items-end justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-medium text-[#FF7038]">
                          {wp.category.name}
                        </p>
                        <h2 className="mt-0.5 line-clamp-1 text-base font-semibold tracking-tight text-white">
                          {wp.title}
                        </h2>
                      </div>
                      <span
                        className="h-4 w-4 shrink-0 rounded-full border border-white/30"
                        style={{ backgroundColor: wp.dominantHex }}
                      />
                    </div>
                  </Link>

                  <div className="flex items-center justify-between px-4 py-3 text-xs text-neutral-400">
                    <span>{wp.variants.length} device sizes</span>
                    <Link
                      href={`/gallery/${wp.slug}`}
                      className="font-medium text-neutral-200 hover:text-[#FF5416]"
                    >
                      {unlocked ? "Download →" : "Unlock →"}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <Footer />
    </main>
  );
}
