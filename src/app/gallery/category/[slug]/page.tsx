import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Footer } from "@/components/Footer";
import { JsonLd } from "@/components/JsonLd";
import { Navbar } from "@/components/Navbar";
import { PillButton } from "@/components/PillButton";
import { WallpaperCard } from "@/components/WallpaperCard";
import { getPublicWallpapers } from "@/lib/catalog";
import { prisma } from "@/lib/db";
import { buildPageMetadata, toAbsoluteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [category, wallpapers] = await Promise.all([
    prisma.category.findUnique({
      where: { slug },
      select: { name: true, description: true },
    }),
    getPublicWallpapers({ category: slug, sort: "newest" }),
  ]);

  if (!category) {
    return buildPageMetadata({
      title: "Category Not Found",
      description: "The requested wallpaper category was not found on CitrusLabs.",
      path: `/gallery/category/${slug}`,
      robotsMode: "noindex-nofollow",
    });
  }

  const coverImage =
    wallpapers[0]?.previewUrl ??
    wallpapers[0]?.mobilePreviewUrl ??
    wallpapers[0]?.thumbnailUrl ??
    undefined;

  return buildPageMetadata({
    title: `${category.name} Oil-Painting Wallpapers`,
    description:
      category.description ??
      `Explore curated ${category.name} impasto oil-painting wallpapers for 4K desktop, ultrawide, iPad, and phone.`,
    path: `/gallery/category/${slug}`,
    image: coverImage,
    imageAlt: `${category.name} oil-painting wallpapers on CitrusLabs`,
    keywords: [
      `${category.name} wallpapers`,
      `${category.name} 4K wallpaper`,
      "impasto oil painting wallpapers",
      "CitrusLabs",
    ],
  });
}

export default async function CategoryLandingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [category, wallpapers] = await Promise.all([
    prisma.category.findUnique({ where: { slug } }),
    getPublicWallpapers({ category: slug, sort: "newest" }),
  ]);

  if (!category) {
    notFound();
  }

  const categoryJsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: `${category.name} Oil-Painting Wallpapers`,
      description:
        category.description ??
        `Curated ${category.name} impasto oil-painting wallpapers for desktop and mobile.`,
      url: toAbsoluteUrl(`/gallery/category/${slug}`),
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
          name: category.name,
          item: toAbsoluteUrl(`/gallery/category/${slug}`),
        },
      ],
    },
  ];

  return (
    <main className="min-h-screen bg-[#0B0B0B] text-white">
      <JsonLd data={categoryJsonLd} />
      <Navbar />

      <section className="mx-auto max-w-6xl px-6 pb-14 pt-4 lg:max-w-[1800px] lg:px-12 xl:px-16">
        <Link
          href="/gallery"
          className="inline-flex items-center gap-2 text-xs font-medium text-neutral-400 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Categories
        </Link>

        <div className="mt-6 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-medium text-[#FF5A1F]">Category</p>
            <h1 className="mt-2 text-4xl font-semibold tracking-[-0.03em] text-white sm:text-5xl">
              {category.name}
            </h1>
            {category.description && (
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-neutral-400">
                {category.description}
              </p>
            )}
          </div>

          <PillButton href="/checkout?tier=PRO" variant="orange">
            Unlock All in Pro Vault
          </PillButton>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {wallpapers.map((wp) => (
            <WallpaperCard key={wp.id} wallpaper={wp} />
          ))}
        </div>
      </section>

      <Footer />
    </main>
  );
}
