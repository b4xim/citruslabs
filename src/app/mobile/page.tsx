import type { Metadata } from "next";
import { Suspense } from "react";
import { ColorFamily, Orientation, WallpaperTier } from "@prisma/client";
import { Smartphone } from "lucide-react";
import { Footer } from "@/components/Footer";
import { GalleryFilters } from "@/components/GalleryFilters";
import { JsonLd } from "@/components/JsonLd";
import { Navbar } from "@/components/Navbar";
import { PillButton } from "@/components/PillButton";
import { WallpaperCard } from "@/components/WallpaperCard";
import { getPublicCategories, getPublicWallpapers } from "@/lib/catalog";
import { buildPageMetadata, toAbsoluteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  searchParams,
}: MobilePageProps): Promise<Metadata> {
  const sp = await searchParams;
  const hasFacetOrSearch = Boolean(
    sp.category || sp.color || sp.tier || sp.orientation || sp.q || sp.sort
  );

  return buildPageMetadata({
    title: "Mobile & 4K Lock Screen Wallpapers",
    description:
      "Vertical 9:16 impasto oil-painting wallpapers sized specifically for iPhone Lock Screen (1290×2796) and Phone 4K (2160×3840) displays.",
    path: "/mobile",
    keywords: [
      "mobile oil painting wallpapers",
      "iPhone lock screen wallpaper 4K",
      "vertical 9:16 art wallpaper",
      "Android 4K wallpapers",
      "CitrusLabs mobile",
    ],
    robotsMode: hasFacetOrSearch ? "noindex-follow" : "index",
  });
}

interface MobilePageProps {
  searchParams: Promise<{
    category?: string;
    color?: string;
    tier?: string;
    orientation?: string;
    q?: string;
    sort?: string;
  }>;
}

export default async function MobileWallpapersPage({
  searchParams,
}: MobilePageProps) {
  const sp = await searchParams;

  const colorFamily =
    sp.color && sp.color in ColorFamily
      ? (sp.color as ColorFamily)
      : undefined;
  const tier =
    sp.tier && sp.tier in WallpaperTier
      ? (sp.tier as WallpaperTier)
      : undefined;
  const orientation =
    sp.orientation && sp.orientation in Orientation
      ? (sp.orientation as Orientation)
      : undefined;
  const sort =
    sp.sort === "oldest" || sp.sort === "title" ? sp.sort : "newest";

  let categories: Awaited<ReturnType<typeof getPublicCategories>> = [];
  let wallpapers: Awaited<ReturnType<typeof getPublicWallpapers>> = [];
  let dbUnavailable = false;

  try {
    [categories, wallpapers] = await Promise.all([
      getPublicCategories(),
      getPublicWallpapers({
        category: sp.category || undefined,
        colorFamily,
        tier,
        orientation,
        mobileOnly: true,
        q: sp.q?.trim() || undefined,
        sort,
      }),
    ]);
  } catch (err) {
    console.error("[mobile] Database query failed:", err);
    dbUnavailable = true;
  }

  const mobileJsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "CitrusLabs Mobile & 4K Lock Screen Wallpapers",
      description:
        "Dedicated vertical 9:16 impasto oil-painting wallpapers for Phone 4K and Lock Screen displays.",
      url: toAbsoluteUrl("/mobile"),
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
          name: "Mobile Wallpapers",
          item: toAbsoluteUrl("/mobile"),
        },
      ],
    },
  ];

  return (
    <main className="min-h-screen bg-[#0B0B0B] text-white">
      <JsonLd data={mobileJsonLd} />
      <Navbar />

      <section className="mx-auto max-w-6xl px-6 pb-8 pt-6 lg:max-w-[1800px] lg:px-12 xl:px-16">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FF5A1F]">
              <Smartphone className="h-3.5 w-3.5" />
              Vertical 9:16 &amp; Lock Screen Editions
            </p>
            <h1 className="mt-2 text-4xl font-semibold tracking-[-0.03em] text-white sm:text-5xl">
              Mobile Wallpapers
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-neutral-400">
              Dedicated vertical impasto oil-painting pieces crafted exclusively
              for Phone 4K (2160×3840) and Lock Screen (1290×2796) displays.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="rounded-full border border-white/10 bg-[#151515] px-4 py-2 text-xs text-neutral-300">
              {wallpapers.length} mobile edition
              {wallpapers.length === 1 ? "" : "s"}
            </span>
            <PillButton href="/gallery" variant="dark">
              All Wallpapers
            </PillButton>
            <PillButton href="/#pricing" variant="orange">
              Unlock Full-Res Vault
            </PillButton>
          </div>
        </div>

        <div className="mt-8">
          <Suspense fallback={null}>
            <GalleryFilters
              categories={categories}
              basePath="/mobile"
              hideMobileFilter
            />
          </Suspense>
        </div>

        {dbUnavailable ? (
          <div className="mt-10 rounded-[24px] border border-amber-500/30 bg-[#141414] p-10 text-center">
            <p className="text-base font-medium text-white">
              Database connection unavailable.
            </p>
          </div>
        ) : wallpapers.length === 0 ? (
          <div className="mt-10 rounded-[24px] border border-white/[0.08] bg-[#141414] p-12 text-center">
            <p className="text-base font-medium text-white">
              No mobile wallpapers match your current filters.
            </p>
            <p className="mt-2 text-sm text-neutral-400">
              Browse the full collection or reset your active filters.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <PillButton href="/mobile" variant="white">
                Reset Filters
              </PillButton>
              <PillButton href="/gallery" variant="dark">
                Browse Full Gallery
              </PillButton>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {wallpapers.map((wp) => (
              <WallpaperCard
                key={wp.id}
                wallpaper={wp}
                aspect="portrait"
                preferMobilePreview
              />
            ))}
          </div>
        )}
      </section>

      <Footer />
    </main>
  );
}
