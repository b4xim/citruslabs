import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Lock, Monitor, Palette, Sparkles, Unlock } from "lucide-react";
import { FavouriteButton } from "@/components/FavouriteButton";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { PillButton } from "@/components/PillButton";
import { VaultVariantActions } from "@/components/VaultVariantActions";
import { canAccessWallpaperTier } from "@/lib/auth/entitlements";
import { getCurrentUser } from "@/lib/auth/session";
import { getPublicWallpaperBySlug } from "@/lib/catalog";
import { COLOR_FAMILY_META, DEVICE_LABELS } from "@/lib/constants";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

function formatBytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default async function WallpaperDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [wallpaper, user] = await Promise.all([
    getPublicWallpaperBySlug(slug),
    getCurrentUser(),
  ]);

  if (!wallpaper) {
    notFound();
  }

  const isEntitled =
    user !== null &&
    canAccessWallpaperTier({
      userTier: user.tier,
      requiredTier: wallpaper.tierRequired,
    });

  let isFavourited = false;
  if (user) {
    const fav = await prisma.favourite.findUnique({
      where: {
        userId_wallpaperId: {
          userId: user.id,
          wallpaperId: wallpaper.id,
        },
      },
    });
    isFavourited = Boolean(fav);
  }

  const colorMeta = COLOR_FAMILY_META[wallpaper.colorFamily];

  return (
    <main className="min-h-screen bg-[#0B0B0B] text-white">
      <Navbar />

      <section className="mx-auto max-w-6xl px-6 pt-4 lg:max-w-[1440px] lg:px-10 2xl:max-w-[1640px]">
        <div className="flex items-center justify-between gap-4">
          <Link
            href={user ? "/vault" : "/gallery"}
            className="inline-flex items-center gap-2 text-xs font-medium text-neutral-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {user ? "Back to Vault" : "Back to Public Gallery"}
          </Link>

          {user && (
            <FavouriteButton
              wallpaperId={wallpaper.id}
              initialFavourited={isFavourited}
            />
          )}
        </div>

        <div className="mt-6 grid gap-8 lg:grid-cols-12">
          {/* Watermarked Preview Frame */}
          <div className="lg:col-span-7">
            <div className="relative overflow-hidden rounded-[26px] border border-white/10 bg-[#141414]">
              {wallpaper.previewUrl ? (
                <img
                  src={wallpaper.previewUrl}
                  alt={`${wallpaper.title} — watermarked preview`}
                  className="h-auto w-full object-cover"
                />
              ) : (
                <div
                  className="aspect-[16/10] w-full"
                  style={{
                    background: `linear-gradient(135deg, #161616 0%, ${wallpaper.dominantHex} 60%, #0b0b0b 100%)`,
                  }}
                />
              )}
            </div>
            <p className="mt-3 text-xs text-neutral-500">
              Showing compressed, watermarked public preview. Full-resolution
              master files are stored privately and delivered via 5–10 minute
              signed links.
            </p>
          </div>

          {/* Artwork Specs & Download / Upgrade Panel */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-[26px] border border-white/[0.08] bg-[#141414] p-6 sm:p-7">
              <div className="flex items-center justify-between gap-3">
                <Link
                  href={`/gallery/category/${wallpaper.category.slug}`}
                  className="text-xs font-medium text-[#FF5A1F] hover:underline"
                >
                  {wallpaper.category.name}
                </Link>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#0B0B0B] px-3 py-1 text-[11px] font-medium text-neutral-300">
                  {isEntitled ? (
                    <Unlock className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Lock className="h-3 w-3 text-[#FF5416]" />
                  )}
                  {wallpaper.tierRequired === "FREE"
                    ? "Free Sample Pack"
                    : wallpaper.tierRequired === "STARTER"
                    ? "Starter Tier"
                    : "Pro Vault"}
                </span>
              </div>

              <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-white">
                {wallpaper.title}
              </h1>

              {wallpaper.description && (
                <p className="mt-3 text-sm leading-relaxed text-neutral-400">
                  {wallpaper.description}
                </p>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-white/[0.08] pt-5 text-xs text-neutral-300">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#0B0B0B] px-3 py-1.5">
                  <span
                    className="h-3 w-3 rounded-full border border-white/25"
                    style={{ backgroundColor: wallpaper.dominantHex }}
                  />
                  <span>
                    {colorMeta.label} ({wallpaper.dominantHex})
                  </span>
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#0B0B0B] px-3 py-1.5">
                  <Palette className="h-3.5 w-3.5 text-[#FF5416]" />
                  <span>AI Oil-Painting Style</span>
                </div>
              </div>

              {wallpaper.tags.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {wallpaper.tags.map((tag) => (
                    <Link
                      key={tag.id}
                      href={`${user ? "/vault" : "/gallery"}?q=${encodeURIComponent(tag.name)}`}
                      className="rounded-full border border-white/10 bg-[#1B1B1B] px-2.5 py-1 text-[11px] text-neutral-300 transition-colors hover:border-[#FF5416]/50 hover:text-white"
                    >
                      #{tag.name}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Size Variants — Live Download/Email buttons when entitled */}
            <div className="rounded-[26px] border border-white/[0.08] bg-[#141414] p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Monitor className="h-4 w-4 text-[#FF5416]" />
                <span>
                  {isEntitled
                    ? "Download or Email Full-Res Sizes"
                    : `Available Display Sizes (${wallpaper.variants.length})`}
                </span>
              </div>

              {isEntitled ? (
                <div className="mt-4">
                  <VaultVariantActions variants={wallpaper.variants} />
                </div>
              ) : (
                <ul className="mt-4 divide-y divide-white/[0.06] text-xs">
                  {wallpaper.variants.map((v) => (
                    <li
                      key={v.id}
                      className="flex items-center justify-between py-2.5"
                    >
                      <div>
                        <span className="font-medium text-neutral-200">
                          {DEVICE_LABELS[v.deviceType]}
                        </span>
                        <span className="ml-2 text-neutral-500">
                          {v.width}×{v.height}
                        </span>
                      </div>
                      <span className="uppercase text-neutral-400">
                        {v.format} · {formatBytes(v.sizeBytes)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Upgrade or Sign-In Prompt when not entitled */}
            {!isEntitled && (
              wallpaper.tierRequired === "FREE" ? (
                <div className="rounded-[26px] border border-white/10 bg-[#151515] p-6">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#FF7038]">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Free Sample Wallpaper</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-neutral-400">
                    Sign in with your email via passwordless magic link to
                    download or email yourself all 5 unwatermarked resolutions.
                  </p>
                  <div className="mt-4">
                    <PillButton
                      href={`/login?next=/gallery/${wallpaper.slug}`}
                      variant="orange"
                      className="w-full"
                    >
                      Sign In Free to Download
                    </PillButton>
                  </div>
                </div>
              ) : (
                <div className="pro-gradient-card rounded-[26px] p-6 text-white">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/85">
                    <Lock className="h-3.5 w-3.5" />
                    <span>
                      {wallpaper.tierRequired === "PRO"
                        ? "Pro Vault Membership Required"
                        : "Starter or Pro Membership Required"}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-white/90">
                    Unlock unwatermarked full-resolution files for all 5 device
                    formats with a single one-time membership.
                  </p>
                  <div className="mt-5 flex flex-col gap-2.5">
                    <PillButton
                      href={`/checkout?tier=${wallpaper.tierRequired}`}
                      variant="white"
                      className="w-full"
                    >
                      Unlock{" "}
                      {wallpaper.tierRequired === "PRO"
                        ? "Pro Vault"
                        : "Starter"}
                    </PillButton>
                    {!user && (
                      <Link
                        href={`/login?next=/gallery/${wallpaper.slug}`}
                        className="text-center text-xs font-medium text-white/90 underline underline-offset-4 hover:text-white"
                      >
                        Already a member? Sign in
                      </Link>
                    )}
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
