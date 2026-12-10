import type { Metadata } from "next";
import { Suspense } from "react";
import { ColorFamily, Orientation, WallpaperTier } from "@prisma/client";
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
}: GalleryPageProps): Promise<Metadata> {
  const sp = await searchParams;
  const hasFacetOrSearch = Boolean(
    sp.category || sp.color || sp.tier || sp.orientation || sp.mobile || sp.q || sp.sort
  );

  return buildPageMetadata({
    title: "Oil-Painting Wallpaper Gallery",
    description:
      "Browse the full CitrusLabs gallery of impasto oil-painting wallpapers for 4K desktop, ultrawide monitors, iPad, and mobile lock screens.",
    path: "/gallery",
    keywords: [
      "oil painting wallpaper gallery",
      "4K desktop wallpapers",
      "ultrawide wallpapers",
      "free oil painting sample wallpapers",
      "CitrusLabs gallery",
    ],
    robotsMode: hasFacetOrSearch ? "noindex-follow" : "index",
  });
}

interface GalleryPageProps {
  searchParams: Promise<{
    category?: string;
    color?: string;
    tier?: string;
    orientation?: string;
    mobile?: string;
    q?: string;
    sort?: string;
  }>;
}

export default async function GalleryPage({ searchParams }: GalleryPageProps) {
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
  const mobileOnly = sp.mobile === "1" ? true : undefined;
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
        mobileOnly,
        q: sp.q?.trim() || undefined,
        sort,
      }),
    ]);
  } catch (err) {
    console.error("[gallery] Database query failed:", err);
    dbUnavailable = true;
  }

  const galleryJsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "CitrusLabs Oil-Painting Wallpaper Gallery",
      description:
        "Browse impasto oil-painting wallpapers formatted for 4K laptop, ultrawide, iPad, and phone screens.",
      url: toAbsoluteUrl("/gallery"),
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
      ],
    },
  ];

  return (
    <main className="min-h-screen bg-[#0B0B0B] text-white">
      <JsonLd data={galleryJsonLd} />
      <Navbar />

      <section className="mx-auto max-w-6xl px-6 pb-8 pt-6 lg:max-w-[1800px] lg:px-12 xl:px-16">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-medium text-[#FF5A1F]">
              Public Preview Archive
            </p>
            <h1 className="mt-2 text-4xl font-semibold tracking-[-0.03em] text-white sm:text-5xl">
              Watermarked Gallery
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-neutral-400">
              Explore all impasto oil-painting works using compressed,
              watermarked previews. Starter and Pro pieces display an upgrade
              prompt until unlocked.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="rounded-full border border-white/10 bg-[#151515] px-4 py-2 text-xs text-neutral-300">
              {wallpapers.length} artwork{wallpapers.length === 1 ? "" : "s"}
            </span>
            <PillButton href="/#pricing" variant="orange">
              Unlock Full-Res Vault
            </PillButton>
          </div>
        </div>

        <div className="mt-8">
          <Suspense fallback={null}>
            <GalleryFilters categories={categories} />
          </Suspense>
        </div>

        {dbUnavailable ? (
          <div className="mt-10 rounded-[24px] border border-amber-500/30 bg-[#141414] p-10 text-center">
            <p className="text-base font-medium text-white">
              Database connection unavailable.
            </p>
            <p className="mt-2 text-sm text-neutral-400">
              Ensure PostgreSQL is running with matching credentials in{" "}
              <code className="text-neutral-200">.env</code> and run{" "}
              <code className="text-neutral-200">npm run db:migrate:deploy && npm run db:seed</code>.
            </p>
          </div>
        ) : wallpapers.length === 0 ? (
          <div className="mt-10 rounded-[24px] border border-white/[0.08] bg-[#141414] p-12 text-center">
            <p className="text-base font-medium text-white">
              No wallpapers match your current filters.
            </p>
            <p className="mt-2 text-sm text-neutral-400">
              Try clearing a colour family or switching category.
            </p>
            <div className="mt-6 flex justify-center">
              <PillButton href="/gallery" variant="white">
                Reset All Filters
              </PillButton>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {wallpapers.map((wp) => (
              <WallpaperCard
                key={wp.id}
                wallpaper={wp}
                preferMobilePreview={Boolean(mobileOnly)}
              />
            ))}
          </div>
        )}
      </section>

      <Footer />
    </main>
  );
}
