import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Lock, Smartphone } from "lucide-react";
import { Footer } from "@/components/Footer";
import { JsonLd } from "@/components/JsonLd";
import { Navbar } from "@/components/Navbar";
import { PillButton } from "@/components/PillButton";
import { PricingSection } from "@/components/PricingSection";
import { SamplePackForm } from "@/components/SamplePackForm";
import { getCurrentUser } from "@/lib/auth/session";
import { getPublicCategories, getPublicWallpapers } from "@/lib/catalog";
import { detectRegionPaymentHint, getActiveTierPricesTable } from "@/lib/payments";
import {
  DEFAULT_OG_IMAGE,
  DEFAULT_SEO_DESCRIPTION,
  DEFAULT_SEO_TITLE,
  SITE_KEYWORDS,
  SITE_NAME,
  buildPageMetadata,
  getSiteUrl,
  toAbsoluteUrl,
} from "@/lib/seo";

import {
  DEFAULT_HERO_IMAGE_URL,
  getHomepageMediaSettings,
  getOfferSettings,
  resolveFreeSampleWallpapers,
  resolveHomepageCategorySections,
  resolveHomepageShowcase,
  resolveMobileWallpapers,
} from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const homepage = await getHomepageMediaSettings();
  return buildPageMetadata({
    title: DEFAULT_SEO_TITLE,
    description: DEFAULT_SEO_DESCRIPTION,
    path: "/",
    image: homepage.heroImageUrl || DEFAULT_OG_IMAGE,
    imageAlt:
      "CitrusLabs impasto oil-painting wallpapers for 4K desktop, ultrawide, iPad, and phone",
    keywords: SITE_KEYWORDS,
    absoluteTitle: true,
  });
}

function formatTierLabel(tier: string): string {
  return tier === "FREE" ? "Free" : tier === "STARTER" ? "Starter" : "Pro";
}

const FALLBACK_SHOWCASE = [
  {
    slug: "amber-ridge-at-first-light",
    title: "Amber Ridge at First Light",
    category: "Atmospheric Landscapes",
    image: "/images/showcase/amber-ridge-at-first-light.webp",
  },
  {
    slug: "ultramarine-tide-study",
    title: "Ultramarine Tide Study",
    category: "Coastal & Maritime",
    image: "/images/showcase/ultramarine-tide-study.webp",
  },
  {
    slug: "vermilion-crest-nocturne",
    title: "Vermilion Crest Nocturne",
    category: "Atmospheric Landscapes",
    image: "/images/showcase/vermilion-crest-nocturne.webp",
  },
  {
    slug: "amethyst-fog-over-fjord",
    title: "Amethyst Fog Over Fjord",
    category: "Atmospheric Landscapes",
    image: "/images/showcase/amethyst-fog-over-fjord.webp",
  },
  {
    slug: "rose-quartz-breaking-wave",
    title: "Rose Quartz Breaking Wave",
    category: "Coastal & Maritime",
    image: "/images/showcase/rose-quartz-breaking-wave.webp",
  },
  {
    slug: "winter-chalk-cliffs",
    title: "Winter Chalk Cliffs",
    category: "Coastal & Maritime",
    image: "/images/showcase/winter-chalk-cliffs.webp",
  },
];

const ARC_TRANSFORMS = [
  "lg:-rotate-6 lg:translate-y-7",
  "lg:-rotate-3 lg:translate-y-2",
  "lg:-rotate-1 lg:translate-y-0",
  "lg:rotate-1 lg:translate-y-0",
  "lg:rotate-3 lg:translate-y-2",
  "lg:rotate-6 lg:translate-y-7",
];

const FAQS = [
  {
    q: "How are these wallpapers created?",
    a: "Every piece in CitrusLabs is digital artwork crafted toward a tactile impasto oil-painting aesthetic—thick palette-knife edges, layered mineral pigments, and visible canvas grain, mastered specifically for modern displays.",
  },
  {
    q: "What display sizes are included in each download?",
    a: "Every wallpaper is exported in five display-matched resolutions: Laptop 4K (3840×2160), Ultrawide (3440×1440), Phone 4K (2160×3840), iPad / Tablet (2732×2048), and Lock Screen (1290×2796).",
  },
  {
    q: "Are subscriptions required?",
    a: "No. Starter and Pro Vault are both single, one-time payments. Once unlocked, your membership stays active without recurring fees.",
  },
  {
    q: "Why are public gallery images watermarked?",
    a: "Public gallery previews are compressed, watermarked WebP images so anyone can browse the composition and colour palette before joining. Unwatermarked full-resolution masters live in a private vault and are delivered via direct download to your devices.",
  },
  {
    q: "What does the personal-use licence allow?",
    a: "You can use downloaded wallpapers across all of your personal laptops, monitors, tablets, and phones. Redistribution, resale, stock re-uploading, or bundling into third-party packs is not permitted.",
  },
];

export default async function HomePage() {
  const reqHeaders = await headers();
  const hint = detectRegionPaymentHint(reqHeaders);
  const [prices, user, homepageSettings, offer] = await Promise.all([
    getActiveTierPricesTable(),
    getCurrentUser(),
    getHomepageMediaSettings(),
    getOfferSettings(),
  ]);

  let dbWallpapers: Awaited<ReturnType<typeof getPublicWallpapers>> = [];
  let dbCategories: Awaited<ReturnType<typeof getPublicCategories>> = [];
  try {
    [dbWallpapers, dbCategories] = await Promise.all([
      getPublicWallpapers({ sort: "newest" }),
      getPublicCategories(),
    ]);
  } catch {
    dbWallpapers = [];
    dbCategories = [];
  }

  const heroImageUrl =
    homepageSettings.heroImageUrl || DEFAULT_HERO_IMAGE_URL;

  const pickedWallpapers = resolveHomepageShowcase({
    wallpapers: dbWallpapers,
    selectedIds: homepageSettings.showcaseWallpaperIds,
    maxItems: 6,
  });

  const showcaseItems =
    pickedWallpapers.length > 0
      ? pickedWallpapers.map((wp, idx) => ({
          key: wp.id,
          href: `/gallery/${wp.slug}`,
          title: wp.title,
          category: wp.category.name,
          variantCount: wp.variants.length || 5,
          image:
            wp.previewUrl ??
            wp.thumbnailUrl ??
            FALLBACK_SHOWCASE[idx % FALLBACK_SHOWCASE.length].image,
        }))
      : FALLBACK_SHOWCASE.map((item) => ({
          key: item.slug,
          href: "/gallery",
          title: item.title,
          category: item.category,
          variantCount: 5,
          image: item.image,
        }));

  const mobileItems = resolveMobileWallpapers(dbWallpapers, 6).map(
    (wp, idx) => ({
      key: wp.id,
      href: wp.mobilePreviewUrl
        ? `/gallery/${wp.slug}?view=mobile`
        : `/gallery/${wp.slug}`,
      title: wp.title,
      category: wp.category.name,
      tierLabel: formatTierLabel(wp.tierRequired),
      image:
        wp.mobilePreviewUrl ??
        wp.mobileThumbnailUrl ??
        wp.previewUrl ??
        wp.thumbnailUrl ??
        FALLBACK_SHOWCASE[idx % FALLBACK_SHOWCASE.length].image,
    })
  );
  const mobileGridClass =
    mobileItems.length === 1
      ? "mx-auto max-w-[240px] grid-cols-1"
      : mobileItems.length === 2
        ? "mx-auto max-w-lg grid-cols-2"
        : mobileItems.length === 3
          ? "mx-auto max-w-3xl grid-cols-2 sm:grid-cols-3"
          : mobileItems.length === 4
            ? "mx-auto max-w-5xl grid-cols-2 sm:grid-cols-4"
            : mobileItems.length === 5
              ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
              : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6";

  const pickedFreeWallpapers = resolveFreeSampleWallpapers(dbWallpapers, 6);
  const freeSampleItems = pickedFreeWallpapers.map((wp, idx) => {
    const desktopImg =
      wp.previewUrl ??
      wp.thumbnailUrl ??
      FALLBACK_SHOWCASE[idx % FALLBACK_SHOWCASE.length].image;
    return {
      key: wp.id,
      href: `/gallery/${wp.slug}`,
      title: wp.title,
      image: desktopImg,
      mobileImage: wp.mobilePreviewUrl ?? desktopImg,
    };
  });
  const freeSampleGridClass =
    freeSampleItems.length === 1
      ? "mx-auto max-w-xs grid-cols-1"
      : freeSampleItems.length === 2
        ? "grid-cols-2"
        : "grid-cols-3";

  const featuredTrio = showcaseItems.slice(0, 3);
  const arcGridClass =
    showcaseItems.length === 1
      ? "mx-auto max-w-xs grid-cols-1"
      : showcaseItems.length === 2
        ? "mx-auto max-w-xl grid-cols-2"
        : showcaseItems.length === 3
          ? "mx-auto max-w-4xl grid-cols-2 sm:grid-cols-3"
          : showcaseItems.length === 4
            ? "mx-auto max-w-5xl grid-cols-2 sm:grid-cols-4"
            : showcaseItems.length === 5
              ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
              : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6";
  const trioGridClass =
    featuredTrio.length === 1
      ? "mx-auto max-w-md md:grid-cols-1"
      : featuredTrio.length === 2
        ? "mx-auto max-w-4xl md:grid-cols-2"
        : "md:grid-cols-3";

  const categorySections = resolveHomepageCategorySections({
    categories: dbCategories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
    })),
    wallpapers: dbWallpapers,
    selectedSlugs: homepageSettings.homepageCategorySlugs,
    maxPerSection: 6,
  });

  const siteUrl = getSiteUrl();
  const homepageJsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: SITE_NAME,
      url: siteUrl,
      logo: toAbsoluteUrl("/brand/logo-mark.png"),
      description: DEFAULT_SEO_DESCRIPTION,
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: SITE_NAME,
      url: siteUrl,
      potentialAction: {
        "@type": "SearchAction",
        target: `${siteUrl}/gallery?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: "CitrusLabs Oil-Painting Wallpaper Vault",
      description:
        "One-time membership granting full-resolution impasto oil-painting wallpaper downloads for 4K Desktop, Ultrawide, iPad, Phone 4K, and Lock Screen.",
      image: toAbsoluteUrl(heroImageUrl),
      brand: {
        "@type": "Brand",
        name: SITE_NAME,
      },
      offers: [
        {
          "@type": "Offer",
          name: "Starter Pack",
          priceCurrency: "USD",
          price: (prices.STARTER.USD / 100).toFixed(2),
          availability: "https://schema.org/InStock",
          url: toAbsoluteUrl("/checkout?tier=STARTER"),
        },
        {
          "@type": "Offer",
          name: "Pro Vault",
          priceCurrency: "USD",
          price: (prices.PRO.USD / 100).toFixed(2),
          availability: "https://schema.org/InStock",
          url: toAbsoluteUrl("/checkout?tier=PRO"),
        },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQS.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.a,
        },
      })),
    },
  ];

  return (
    <main className="min-h-screen bg-[#0B0B0B] text-white">
      <JsonLd data={homepageJsonLd} />
      {/* HERO FRAME — Styled after the rounded burnt-orange/charcoal hero in reference */}
      <section className="mx-auto max-w-6xl px-4 pt-4 sm:px-6 sm:pt-6 lg:max-w-[1800px] lg:px-12 xl:px-16">
        <div className="relative overflow-hidden rounded-[28px] border border-white/10 bg-[#141414]">
          <img
            src={heroImageUrl}
            alt="Impasto oil painting of misty mountain ridges in burnt orange and deep charcoal"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div
            aria-hidden
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(125deg, rgba(255, 84, 22, 0.56) 0%, rgba(28, 14, 10, 0.52) 45%, rgba(11, 11, 11, 0.90) 100%)",
            }}
          />

          <div className="relative z-10 flex min-h-[580px] flex-col justify-between p-6 sm:p-10 lg:p-12">
            <Navbar embedded />

            <div className="my-14 grid items-end gap-10 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <p className="mb-3 text-sm font-medium text-[#FFB396]">
                  Curated art in an oil-painting style
                </p>
                <h1 className="text-5xl font-semibold leading-[0.96] tracking-[-0.04em] text-white sm:text-6xl lg:text-[74px]">
                  Canvas Texture.
                  <br />
                  Every Screen.
                </h1>
                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <PillButton href="/gallery" variant="white">
                    Explore Gallery
                  </PillButton>
                  <Link
                    href="/#sample-pack"
                    className="rounded-full border border-white/25 bg-black/25 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-md transition-colors hover:bg-black/45"
                  >
                    Get 6 Free Samples
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-5 lg:pb-2">
                <p className="text-xl font-medium leading-snug tracking-tight text-white">
                  Tactile impasto brushwork, built for sharp modern displays.
                </p>
                <p className="mt-3 text-sm leading-relaxed text-neutral-200/85">
                  Every piece is crafted to capture heavy palette-knife texture
                  across 4K desktop, 21:9 ultrawide, iPad, and lock-screen
                  aspect ratios.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-6 border-t border-white/15 pt-6 text-xs sm:grid-cols-4">
              <div>
                <span className="font-semibold text-[#FFB396]">#01</span>
                <p className="mt-1 font-medium text-white">Impasto Oil Style</p>
              </div>
              <div>
                <span className="font-semibold text-[#FFB396]">#02</span>
                <p className="mt-1 font-medium text-white">5 Device Formats</p>
              </div>
              <div>
                <span className="font-semibold text-[#FFB396]">#03</span>
                <p className="mt-1 font-medium text-white">
                  Direct Vault Downloads
                </p>
              </div>
              <div>
                <span className="font-semibold text-[#FFB396]">#04</span>
                <p className="mt-1 font-medium text-white">One-Time Access</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PANORAMIC ARCED GALLERY SHOWCASE (Desktop & Tablet/Other Devices — Main Image) */}
      <section
        className={`mx-auto max-w-6xl px-6 pt-24 sm:pt-32 lg:max-w-[1800px] lg:px-12 xl:px-16 ${
          mobileItems.length > 0 ? "hidden md:block" : ""
        }`}
      >
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-medium text-[#FF5A1F]">
            Behind the Brushwork
          </p>
          <h2 className="mt-3 text-4xl font-semibold leading-[1.05] tracking-[-0.03em] text-white sm:text-5xl">
            Curious What&apos;s Inside
            <br />
            the Vault?
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-neutral-400">
            Browse watermarked previews across coastal seascapes, alpine
            horizons, botanical shadows, and nocturnal stone studies.
          </p>
          <div className="mt-7 flex justify-center">
            <PillButton href="/gallery" variant="orange">
              Browse Full Gallery
            </PillButton>
          </div>
        </div>

        <div className={`mt-14 grid gap-3 lg:gap-4 lg:pb-8 ${arcGridClass}`}>
          {showcaseItems.map((item, idx) => (
            <Link
              key={item.key}
              href={item.href}
              className={`group relative aspect-[3/4] overflow-hidden rounded-2xl border border-white/10 bg-[#151515] transition-all duration-300 hover:z-10 hover:scale-[1.03] hover:border-[#FF5416]/60 ${
                ARC_TRANSFORMS[idx % ARC_TRANSFORMS.length]
              }`}
            >
              <img
                src={item.image}
                alt={item.title}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-80" />
              <div className="absolute bottom-3 left-3 right-3">
                <p className="line-clamp-1 text-xs font-semibold text-white">
                  {item.title}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* EDITORIAL SPLIT + SELECTED WORKS TRIO (Desktop & Tablet/Other Devices — Main Image) */}
      <section
        className={`mx-auto max-w-6xl px-6 pt-28 sm:pt-36 lg:max-w-[1800px] lg:px-12 xl:px-16 ${
          mobileItems.length > 0 ? "hidden md:block" : ""
        }`}
      >
        <div className="grid items-end gap-8 md:grid-cols-12">
          <div className="md:col-span-7">
            <p className="text-xs font-medium text-[#FF5A1F]">Selected Works</p>
            <h2 className="mt-3 text-4xl font-semibold leading-[1.06] tracking-[-0.03em] text-white sm:text-5xl">
              Shaping Digital Spaces
              <br />
              That Feel Tactile
            </h2>
          </div>
          <div className="md:col-span-5">
            <p className="text-sm leading-relaxed text-neutral-400">
              Each artwork is processed into five calibrated crops so thick
              brushstrokes sit naturally on 16:9 laptops, 21:9 ultrawides, iPads,
              and vertical lock screens.
            </p>
            <div className="mt-5">
              <PillButton href="/gallery" variant="orange">
                Filter by Colour &amp; Size
              </PillButton>
            </div>
          </div>
        </div>

        <div className={`mt-10 grid gap-5 ${trioGridClass}`}>
          {featuredTrio.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className="group relative aspect-[4/4.6] overflow-hidden rounded-[24px] border border-white/[0.08] bg-[#151515]"
            >
              <img
                src={item.image}
                alt={item.title}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#FF7038]">
                    {item.category}
                  </p>
                  <h3 className="mt-1 text-xl font-semibold tracking-tight text-white">
                    {item.title}
                  </h3>
                </div>
                <span className="rounded-full border border-white/15 bg-black/50 px-3 py-1 text-[11px] font-medium text-neutral-200 backdrop-blur-md">
                  {item.variantCount} Sizes
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* DEDICATED MOBILE WALLPAPERS SECTION (Mobile Only — Vertical Previews) */}
      {mobileItems.length > 0 && (
        <section className="mx-auto max-w-6xl px-6 pt-20 md:hidden">
          <div className="flex flex-col justify-between gap-5">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FF5A1F]">
                <Smartphone className="h-3.5 w-3.5" />
                Phone &amp; Lock Screen Editions
              </p>
              <h2 className="mt-2.5 text-3xl font-semibold leading-[1.08] tracking-[-0.03em] text-white">
                Crafted for Vertical Displays
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-neutral-400">
                Mobile 9:16 artworks composed specifically for Phone 4K and
                lock screens — included across Free, Starter, and Pro Vault
                tiers.
              </p>
            </div>
            <div>
              <PillButton href="/mobile" variant="orange">
                Browse Mobile Wallpapers
              </PillButton>
            </div>
          </div>

          <div className={`mt-8 grid gap-3.5 ${mobileGridClass}`}>
            {mobileItems.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                className="group relative aspect-[9/16] overflow-hidden rounded-[24px] border border-white/[0.1] bg-[#151515] transition-all duration-300 hover:border-[#FF5416]/60"
              >
                <img
                  src={item.image}
                  alt={item.title}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/25" />
                <span className="absolute left-2.5 top-2.5 rounded-full border border-white/15 bg-black/60 px-2 py-0.5 text-[10px] font-medium text-neutral-200 backdrop-blur-md">
                  {item.tierLabel}
                </span>
                <div className="absolute bottom-3 left-3 right-3">
                  <p className="truncate text-[10px] font-medium text-[#FF7038]">
                    {item.category}
                  </p>
                  <h3 className="mt-0.5 truncate text-xs font-semibold text-white">
                    {item.title}
                  </h3>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ADMIN-SELECTED FEATURED CATEGORY SECTIONS (2 Slots — Device-Matched Previews) */}
      {categorySections.map((section, sectionIdx) => (
        <section
          key={section.category.id}
          className="mx-auto max-w-6xl px-6 pt-24 sm:pt-32 lg:max-w-[1800px] lg:px-12 xl:px-16"
        >
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-medium text-[#FF5A1F]">
                Featured Category {String(sectionIdx + 1).padStart(2, "0")}
              </p>
              <h2 className="mt-2.5 text-3xl font-semibold leading-[1.06] tracking-[-0.03em] text-white sm:text-5xl">
                {section.category.name}
              </h2>
              {section.category.description && (
                <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-neutral-400">
                  {section.category.description}
                </p>
              )}
            </div>
            <div className="shrink-0">
              <PillButton
                href={`/gallery/category/${section.category.slug}`}
                variant="dark"
              >
                Explore {section.category.name}
              </PillButton>
            </div>
          </div>

          {/* Mobile view: vertical mobile wallpaper previews only */}
          <div className="mt-8 grid grid-cols-2 gap-3.5 md:hidden">
            {section.mobileItems.map((wp, idx) => {
              const mobileImg =
                wp.mobilePreviewUrl ??
                wp.mobileThumbnailUrl ??
                wp.previewUrl ??
                wp.thumbnailUrl ??
                FALLBACK_SHOWCASE[idx % FALLBACK_SHOWCASE.length].image;
              const href = wp.mobilePreviewUrl
                ? `/gallery/${wp.slug}?view=mobile`
                : `/gallery/${wp.slug}`;
              return (
                <Link
                  key={wp.id}
                  href={href}
                  className="group relative aspect-[9/16] overflow-hidden rounded-[22px] border border-white/[0.1] bg-[#151515] transition-all duration-300 hover:border-[#FF5416]/60"
                >
                  <img
                    src={mobileImg}
                    alt={wp.title}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/25" />
                  <span className="absolute left-2.5 top-2.5 rounded-full border border-white/15 bg-black/60 px-2 py-0.5 text-[10px] font-medium text-neutral-200 backdrop-blur-md">
                    {formatTierLabel(wp.tierRequired)}
                  </span>
                  <div className="absolute bottom-3 left-3 right-3">
                    <p className="truncate text-[10px] font-medium text-[#FF7038]">
                      {wp.category.name}
                    </p>
                    <h3 className="mt-0.5 truncate text-xs font-semibold text-white">
                      {wp.title}
                    </h3>
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Desktop & tablet view: main desktop previews only */}
          <div
            className={`mt-10 hidden gap-5 md:grid ${
              section.desktopItems.length === 1
                ? "max-w-xl grid-cols-1"
                : section.desktopItems.length === 2
                  ? "grid-cols-2"
                  : "md:grid-cols-2 lg:grid-cols-3"
            }`}
          >
            {section.desktopItems.map((wp, idx) => {
              const desktopImg =
                wp.previewUrl ??
                wp.thumbnailUrl ??
                FALLBACK_SHOWCASE[idx % FALLBACK_SHOWCASE.length].image;
              return (
                <Link
                  key={wp.id}
                  href={`/gallery/${wp.slug}`}
                  className="group relative aspect-[16/10] overflow-hidden rounded-[22px] border border-white/[0.08] bg-[#151515] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#FF5416]/50"
                >
                  <img
                    src={desktopImg}
                    alt={wp.title}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/20" />
                  <span className="absolute left-3.5 top-3.5 rounded-full border border-white/15 bg-black/60 px-2.5 py-0.5 text-[10px] font-medium text-neutral-200 backdrop-blur-md">
                    {formatTierLabel(wp.tierRequired)}
                  </span>
                  <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[#FF7038]">
                        {wp.category.name}
                      </p>
                      <h3 className="mt-0.5 truncate text-base font-semibold tracking-tight text-white">
                        {wp.title}
                      </h3>
                    </div>
                    <span className="shrink-0 rounded-full border border-white/15 bg-black/50 px-2.5 py-1 text-[10px] font-medium text-neutral-200 backdrop-blur-md">
                      {wp.variants.length || 5} Sizes
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ))}

      {/* FREE SAMPLE PACK EMAIL SIGNUP */}
      <section id="sample-pack" className="mx-auto max-w-6xl px-6 pt-28 sm:pt-32 lg:max-w-[1800px] lg:px-12 xl:px-16">
        <div className="grid items-center gap-10 rounded-[28px] border border-white/[0.08] bg-[#141414] p-7 sm:p-10 lg:grid-cols-12 lg:p-12">
          <div className="lg:col-span-6">
            <p className="text-xs font-medium text-[#FF5A1F]">
              Complimentary Sample Pack
            </p>
            <h2 className="mt-3 text-3xl font-semibold leading-[1.08] tracking-[-0.03em] text-white sm:text-4xl">
              Try 6 Oil-Style Wallpapers Free
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-neutral-400">
              Create a free account with email or Google to download the 6-piece
              starter sample set directly and test how impasto brushwork renders
              on your own monitor or phone before upgrading.
            </p>
            <SamplePackForm isSignedIn={Boolean(user)} />
          </div>

          {freeSampleItems.length > 0 ? (
            <div className={`grid gap-3 lg:col-span-6 ${freeSampleGridClass}`}>
              {freeSampleItems.map((item) => (
                <Link
                  key={item.key}
                  href={item.href}
                  className="group relative aspect-square overflow-hidden rounded-2xl border border-white/10 bg-[#0B0B0B]"
                >
                  <img
                    src={item.mobileImage}
                    alt={item.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 md:hidden"
                  />
                  <img
                    src={item.image}
                    alt={item.title}
                    className="hidden h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 md:block"
                  />
                </Link>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#0B0B0B] p-8 text-center text-xs text-neutral-400 lg:col-span-6">
              <div>
                <p className="font-medium text-neutral-200">
                  Free Sample Wallpapers Coming Soon
                </p>
                <Link
                  href="/gallery?tier=FREE"
                  className="mt-2 inline-block text-[#FF7038] underline hover:text-white"
                >
                  Browse Free Gallery →
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* PRICING — Interactive USD / INR Method Selector */}
      <PricingSection
        prices={prices}
        defaultMethod={hint.suggestedMethod}
        offer={offer}
      />

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-6xl px-6 pt-28 sm:pt-36 lg:max-w-[1800px] lg:px-12 xl:px-16">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="text-xs font-medium text-[#FF5A1F]">FAQ</p>
            <h2 className="mt-3 text-3xl font-semibold leading-[1.08] tracking-[-0.03em] text-white sm:text-4xl">
              Clear Answers, Zero Fluff.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-neutral-400">
              Everything you need to know about our impasto oil-painting
              aesthetic, resolution sizing, and one-time access.
            </p>
            <div className="mt-6 flex items-center gap-2 text-xs text-neutral-400">
              <Lock className="h-3.5 w-3.5 text-[#FF5416]" />
              <span>Full-res files unlock cleanly via direct member downloads</span>
            </div>
          </div>

          <div className="space-y-3 lg:col-span-7">
            {FAQS.map((item) => (
              <details
                key={item.q}
                className="group rounded-2xl border border-white/[0.08] bg-[#141414] px-6 py-4"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-white">
                  <span>{item.q}</span>
                  <span className="text-lg text-[#FF5416] transition-transform group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-neutral-400">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
