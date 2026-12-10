import type { Metadata } from "next";

export const SITE_NAME = "CitrusLabs";
export const DEFAULT_SEO_TITLE =
  "CitrusLabs — Oil-Painting Wallpapers for Every Screen";
export const DEFAULT_SEO_DESCRIPTION =
  "Curated high-resolution wallpaper archive in an impasto oil-painting style. Crafted for 4K desktop, ultrawide, iPad, and iPhone lock screens.";
export const DEFAULT_OG_IMAGE = "/images/hero-impasto.jpg";

export const SITE_KEYWORDS = [
  "oil painting wallpapers",
  "impasto wallpapers",
  "4K desktop wallpapers",
  "ultrawide 21:9 wallpapers",
  "iPhone 4K wallpapers",
  "lock screen wallpapers",
  "iPad wallpapers",
  "digital art wallpapers",
  "CitrusLabs",
];

/**
 * Returns the normalized canonical site origin without a trailing slash.
 */
export function getSiteUrl(): string {
  const raw = process.env.APP_URL?.trim();
  if (!raw) return "https://citruslabs.co";
  try {
    const parsed = new URL(raw);
    return parsed.origin.replace(/\/+$/, "");
  } catch {
    return "https://citruslabs.co";
  }
}

/**
 * Resolves a relative path or external URL to an absolute canonical URL.
 */
export function toAbsoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const normalized = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${getSiteUrl()}${normalized}`;
}

/**
 * Serializes structured data safely for inline `<script type="application/ld+json">`.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export interface BuildPageMetadataOptions {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  imageAlt?: string;
  type?: "website" | "article";
  keywords?: string[];
  /**
   * "noindex-follow" is ideal for search/filtered gallery views;
   * "noindex-nofollow" is ideal for private/error/auth pages.
   */
  robotsMode?: "index" | "noindex-follow" | "noindex-nofollow";
  absoluteTitle?: boolean;
}

/**
 * Builds consistent Next.js Metadata with canonical URL, Open Graph, and Twitter Card tags.
 */
export function buildPageMetadata({
  title,
  description,
  path,
  image,
  imageAlt,
  type = "website",
  keywords,
  robotsMode = "index",
  absoluteTitle = false,
}: BuildPageMetadataOptions): Metadata {
  const canonicalPath = path.startsWith("/") ? path : `/${path}`;
  const resolvedImage = toAbsoluteUrl(image || DEFAULT_OG_IMAGE);
  const fullTitle =
    absoluteTitle || title.includes(SITE_NAME) ? title : `${title} — ${SITE_NAME}`;

  const robots: Metadata["robots"] =
    robotsMode === "noindex-nofollow"
      ? { index: false, follow: false }
      : robotsMode === "noindex-follow"
        ? { index: false, follow: true }
        : {
            index: true,
            follow: true,
            googleBot: {
              index: true,
              follow: true,
              "max-image-preview": "large",
              "max-snippet": -1,
              "max-video-preview": -1,
            },
          };

  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    ...(keywords && keywords.length > 0 ? { keywords } : {}),
    alternates: {
      canonical: canonicalPath,
    },
    robots,
    openGraph: {
      type,
      siteName: SITE_NAME,
      locale: "en_US",
      url: toAbsoluteUrl(canonicalPath),
      title: fullTitle,
      description,
      images: [
        {
          url: resolvedImage,
          alt: imageAlt ?? fullTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [resolvedImage],
    },
  };
}
