import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Lock, Monitor, Palette, Sparkles, Unlock } from "lucide-react";
import { FavouriteButton } from "@/components/FavouriteButton";
import { Footer } from "@/components/Footer";
import { JsonLd } from "@/components/JsonLd";
import { Navbar } from "@/components/Navbar";
import { PillButton } from "@/components/PillButton";
import { VaultVariantActions } from "@/components/VaultVariantActions";
import { WallpaperDetailPreview } from "@/components/WallpaperDetailPreview";
import { canAccessWallpaperTier } from "@/lib/auth/entitlements";
import { getCurrentUser } from "@/lib/auth/session";
import { getPublicWallpaperBySlug } from "@/lib/catalog";
import { COLOR_FAMILY_META, DEVICE_LABELS } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { SITE_NAME, buildPageMetadata, toAbsoluteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const wallpaper = await getPublicWallpaperBySlug(slug);

  if (!wallpaper) {
    return buildPageMetadata({
      title: "Wallpaper Not Found",
      description: "The requested wallpaper could not be found on CitrusLabs.",
      path: `/gallery/${slug}`,
      robotsMode: "noindex-nofollow",
    });
  }

  const tierText =
    wallpaper.tierRequired === "FREE"
      ? "Free Sample"
      : wallpaper.tierRequired === "STARTER"
        ? "Starter Tier"
        : "Pro Vault";
  const colorLabel = COLOR_FAMILY_META[wallpaper.colorFamily].label;
  const fallbackDesc = `${wallpaper.title} — ${wallpaper.category.name} impasto oil-painting wallpaper (${colorLabel}, ${tierText}) crafted for 4K Desktop, Ultrawide, iPad, and Phone Lock Screen.`;
  const ogImage =
    wallpaper.previewUrl ??
    wallpaper.mobilePreviewUrl ??
    wallpaper.thumbnailUrl ??
    undefined;

  return buildPageMetadata({
    title: `${wallpaper.title} — ${wallpaper.category.name} Wallpaper`,
    description: wallpaper.description?.trim()
      ? `${wallpaper.description.trim()} Available in 4K desktop, ultrawide, iPad, and phone editions.`
      : fallbackDesc,
    path: `/gallery/${wallpaper.slug}`,
    image: ogImage,
    imageAlt: `${wallpaper.title} — CitrusLabs impasto oil-painting wallpaper`,
    type: "article",
    keywords: [
      wallpaper.title,
      ...wallpaper.categories.map((c) => c.name),
      colorLabel,
      "impasto oil painting wallpaper",
      "4K wallpaper",
      ...wallpaper.tags.map((t) => t.name),
    ],
  });
}

function formatBytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default async function WallpaperDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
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
  const artworkImageUrl =
    wallpaper.previewUrl ?? wallpaper.mobilePreviewUrl ?? wallpaper.thumbnailUrl;

  const wallpaperJsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "VisualArtwork",
      name: wallpaper.title,
      description:
        wallpaper.description ??
        `${wallpaper.title} — ${wallpaper.category.name} impasto oil-painting wallpaper.`,
      artMedium: "Digital Impasto Oil Painting",
      artworkSurface: "Digital 4K & Mobile Canvas",
      url: toAbsoluteUrl(`/gallery/${wallpaper.slug}`),
      ...(artworkImageUrl ? { image: toAbsoluteUrl(artworkImageUrl) } : {}),
      creator: {
        "@type": "Organization",
        name: SITE_NAME,
      },
      license: toAbsoluteUrl("/licence"),
      keywords: [
        ...wallpaper.categories.map((c) => c.name),
        colorMeta.label,
        ...wallpaper.tags.map((t) => t.name),
      ].join(", "),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: toAbsoluteUrl("/"),
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Gallery",
          item: toAbsoluteUrl("/gallery"),
        },
        {
          "@type": "ListItem",
          position: 3,
          name: wallpaper.category.name,
          item: toAbsoluteUrl(`/gallery/category/${wallpaper.category.slug}`),
        },
        {
          "@type": "ListItem",
          position: 4,
          name: wallpaper.title,
          item: toAbsoluteUrl(`/gallery/${wallpaper.slug}`),
        },
      ],
    },
  ];

  return (
    <main className="min-h-screen bg-[#0B0B0B] text-white">
      <JsonLd data={wallpaperJsonLd} />
      <Navbar />

      <section className="mx-auto max-w-6xl px-6 pt-4 lg:max-w-[1800px] lg:px-12 xl:px-16">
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
            <WallpaperDetailPreview
              title={wallpaper.title}
              dominantHex={wallpaper.dominantHex}
              desktopUrl={wallpaper.previewUrl}
              mobileUrl={wallpaper.mobilePreviewUrl}
              initialView={sp.view === "mobile" ? "mobile" : "desktop"}
            />
            <p className="mt-3 text-xs text-neutral-500">
              Showing compressed, watermarked public preview. Full-resolution
              master files are stored privately and delivered via direct
              download in your Vault.
            </p>
          </div>

          {/* Artwork Specs & Download / Upgrade Panel */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-[26px] border border-white/[0.08] bg-[#141414] p-6 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {wallpaper.categories.map((cat) => (
                    <Link
                      key={cat.id}
                      href={`/gallery/category/${cat.slug}`}
                      className="text-xs font-medium text-[#FF5A1F] hover:underline"
                    >
                      {cat.name}
                    </Link>
                  ))}
                </div>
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
                  <span>{colorMeta.label}</span>
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#0B0B0B] px-3 py-1.5">
                  <Palette className="h-3.5 w-3.5 text-[#FF5416]" />
                  <span>Impasto Oil-Painting Style</span>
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

            {/* Size Variants — Direct Download buttons when entitled */}
            <div className="rounded-[26px] border border-white/[0.08] bg-[#141414] p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Monitor className="h-4 w-4 text-[#FF5416]" />
                <span>
                  {isEntitled
                    ? "Download Full-Res Sizes"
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
                    Sign in with your account to directly download all 5
                    unwatermarked resolutions for free.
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
